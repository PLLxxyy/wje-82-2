const request = require('supertest');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');
const bcrypt = require('bcryptjs');

const TEST_DB_PATH = path.join(__dirname, 'test-concert-fan.db');

let app;
let initDatabase;
let JWT_SECRET;

function removeTestDb() {
  if (fs.existsSync(TEST_DB_PATH)) {
    fs.unlinkSync(TEST_DB_PATH);
  }
}

beforeAll(async () => {
  removeTestDb();
  const server = require('../server');
  app = server.app;
  initDatabase = server.initDatabase;
  JWT_SECRET = server.JWT_SECRET;
  await initDatabase(TEST_DB_PATH);
  await seedTestData();
  await initDatabase(TEST_DB_PATH);
});

afterAll(() => {
  removeTestDb();
});

let testUserId;
let testToken;
let concertIds = [];
let artistIds = [];

async function seedTestData() {
  const SQL = await initSqlJs();
  const fileBuffer = fs.readFileSync(TEST_DB_PATH);
  const db = new SQL.Database(fileBuffer);

  const hashedPassword = bcrypt.hashSync('testpass123', 10);
  db.run(
    `INSERT INTO users (username, password, nickname, city) VALUES ('testuser', '${hashedPassword}', '测试用户', '北京')`
  );
  testUserId = db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
  testToken = jwt.sign({ id: testUserId, username: 'testuser' }, JWT_SECRET, { expiresIn: '1d' });

  const artistNames = ['周杰伦', '林俊杰', '五月天'];
  for (const name of artistNames) {
    db.run(`INSERT OR IGNORE INTO artists (name, description, genre) VALUES ('${name}', '测试艺人', '流行')`);
  }

  const artistRows = db.exec('SELECT id, name FROM artists ORDER BY id');
  artistIds = artistRows[0].values.map(r => ({ id: r[0], name: r[1] }));

  const concerts = [
    { title: '周杰伦「嘉年华」北京站', artistId: artistIds[0].id, venue: '国家体育场', city: '北京', date: '2026-07-15' },
    { title: '周杰伦「嘉年华」上海站', artistId: artistIds[0].id, venue: '梅赛德斯奔驰中心', city: '上海', date: '2026-08-20' },
    { title: '林俊杰「JJ20」北京站', artistId: artistIds[1].id, venue: '五棵松体育馆', city: '北京', date: '2026-06-10' },
    { title: '林俊杰「JJ20」广州站', artistId: artistIds[1].id, venue: '天河体育中心', city: '广州', date: '2026-09-05' },
    { title: '五月天「人生无限公司」上海站', artistId: artistIds[2].id, venue: '虹口足球场', city: '上海', date: '2026-10-01' },
  ];

  for (const c of concerts) {
    db.run(`INSERT INTO concerts (title, artist_id, venue, city, concert_date) 
            VALUES ('${c.title}', ${c.artistId}, '${c.venue}', '${c.city}', '${c.date}')`);
  }

  const concertRows = db.exec('SELECT id, title FROM concerts ORDER BY id');
  concertIds = concertRows[0].values.map(r => ({ id: r[0], title: r[1] }));

  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(TEST_DB_PATH, buffer);
  db.close();
}

describe('演唱会列表筛选 API', () => {
  test('GET /api/concerts 返回所有演唱会及筛选维度', async () => {
    const res = await request(app).get('/api/concerts');
    expect(res.statusCode).toBe(200);
    expect(res.body.concerts).toBeDefined();
    expect(res.body.artists).toBeDefined();
    expect(res.body.cities).toBeDefined();
    expect(res.body.concerts.length).toBe(5);
    expect(res.body.artists.length).toBe(3);
    expect(res.body.cities.length).toBe(3);
  });

  test('GET /api/concerts?artistId=X 按艺人筛选', async () => {
    const jayId = artistIds.find(a => a.name === '周杰伦').id;
    const res = await request(app).get(`/api/concerts?artistId=${jayId}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.concerts.length).toBe(2);
    for (const c of res.body.concerts) {
      expect(c.artist_name).toBe('周杰伦');
    }
  });

  test('GET /api/concerts?city=X 按城市筛选', async () => {
    const res = await request(app).get('/api/concerts?city=北京');
    expect(res.statusCode).toBe(200);
    expect(res.body.concerts.length).toBe(2);
    for (const c of res.body.concerts) {
      expect(c.city).toBe('北京');
    }
  });

  test('GET /api/concerts?city=X 模糊匹配城市', async () => {
    const res = await request(app).get('/api/concerts?city=北');
    expect(res.statusCode).toBe(200);
    expect(res.body.concerts.length).toBe(2);
  });

  test('GET /api/concerts 艺人 + 城市组合筛选', async () => {
    const jayId = artistIds.find(a => a.name === '周杰伦').id;
    const res = await request(app).get(`/api/concerts?artistId=${jayId}&city=北京`);
    expect(res.statusCode).toBe(200);
    expect(res.body.concerts.length).toBe(1);
    expect(res.body.concerts[0].artist_name).toBe('周杰伦');
    expect(res.body.concerts[0].city).toBe('北京');
  });

  test('GET /api/concerts 筛选无结果时返回空数组', async () => {
    const res = await request(app).get('/api/concerts?city=不存在的城市');
    expect(res.statusCode).toBe(200);
    expect(res.body.concerts.length).toBe(0);
  });

  test('GET /api/concerts 返回 wishedIds 字段（未登录为空）', async () => {
    const res = await request(app).get('/api/concerts');
    expect(res.statusCode).toBe(200);
    expect(res.body.wishedIds).toBeDefined();
    expect(Array.isArray(res.body.wishedIds)).toBe(true);
  });

  test('GET /api/concerts 已登录时返回正确的 wishedIds', async () => {
    const concertId = concertIds[0].id;
    await request(app)
      .post('/api/user/concerts/wish')
      .set('Authorization', `Bearer ${testToken}`)
      .send({ concertId });

    const res = await request(app)
      .get('/api/concerts')
      .set('Authorization', `Bearer ${testToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.wishedIds).toContain(concertId);
  });
});

describe('想去标记 API', () => {
  test('POST /api/user/concerts/wish 未登录返回 401', async () => {
    const res = await request(app)
      .post('/api/user/concerts/wish')
      .send({ concertId: concertIds[0].id });
    expect(res.statusCode).toBe(401);
  });

  test('POST /api/user/concerts/wish 标记想去', async () => {
    const concertId = concertIds[1].id;
    const res = await request(app)
      .post('/api/user/concerts/wish')
      .set('Authorization', `Bearer ${testToken}`)
      .send({ concertId });
    expect(res.statusCode).toBe(200);
    expect(res.body.wished).toBe(true);
  });

  test('POST /api/user/concerts/wish 取消想去', async () => {
    const concertId = concertIds[1].id;
    const res = await request(app)
      .post('/api/user/concerts/wish')
      .set('Authorization', `Bearer ${testToken}`)
      .send({ concertId });
    expect(res.statusCode).toBe(200);
    expect(res.body.wished).toBe(false);
  });

  test('GET /api/user/wish-concerts 获取想去列表', async () => {
    const c1 = concertIds[2].id;
    const c2 = concertIds[3].id;
    await request(app)
      .post('/api/user/concerts/wish')
      .set('Authorization', `Bearer ${testToken}`)
      .send({ concertId: c1 });
    await request(app)
      .post('/api/user/concerts/wish')
      .set('Authorization', `Bearer ${testToken}`)
      .send({ concertId: c2 });

    const res = await request(app)
      .get('/api/user/wish-concerts')
      .set('Authorization', `Bearer ${testToken}`);
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThanOrEqual(2);
    expect(res.body[0].artist_name).toBeDefined();
  });
});

describe('个人页汇总 API', () => {
  test('GET /api/users/:id 返回 wishConcerts 列表', async () => {
    const res = await request(app).get(`/api/users/${testUserId}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.wishConcerts).toBeDefined();
    expect(Array.isArray(res.body.wishConcerts)).toBe(true);
    expect(res.body.wishConcerts.length).toBeGreaterThan(0);
  });

  test('GET /api/users/:id 返回 concerts 和 wishConcerts 两个独立列表', async () => {
    const res = await request(app).get(`/api/users/${testUserId}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.concerts).toBeDefined();
    expect(res.body.wishConcerts).toBeDefined();
    expect(Array.isArray(res.body.concerts)).toBe(true);
    expect(Array.isArray(res.body.wishConcerts)).toBe(true);
  });
});

describe('数据库迁移兼容性', () => {
  test('migrateDatabase 在现有数据库上能正常创建 user_wish_concerts 表', async () => {
    const res = await request(app)
      .post('/api/user/concerts/wish')
      .set('Authorization', `Bearer ${testToken}`)
      .send({ concertId: concertIds[4].id });
    expect(res.statusCode).toBe(200);
    expect(res.body.wished).toBeDefined();
  });
});
