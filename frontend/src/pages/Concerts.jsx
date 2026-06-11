import { useState, useEffect } from 'react';
import api from '../api';
import '../styles.css';

function Concerts({ user }) {
  const [concerts, setConcerts] = useState([]);
  const [artists, setArtists] = useState([]);
  const [cities, setCities] = useState([]);
  const [wishedIds, setWishedIds] = useState([]);
  const [selectedArtist, setSelectedArtist] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchConcerts();
  }, [selectedArtist, selectedCity]);

  const fetchConcerts = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedArtist) params.append('artistId', selectedArtist);
      if (selectedCity) params.append('city', selectedCity);
      const res = await api.get(`/concerts${params.toString() ? `?${params.toString()}` : ''}`);
      setConcerts(res.data.concerts || []);
      setArtists(res.data.artists || []);
      setCities(res.data.cities || []);
      setWishedIds(res.data.wishedIds || []);
    } catch (error) {
      console.error('获取演唱会列表失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleWish = async (concertId, e) => {
    e.stopPropagation();
    try {
      const res = await api.post('/user/concerts/wish', { concertId });
      if (res.data.wished) {
        setWishedIds(prev => [...prev, concertId]);
      } else {
        setWishedIds(prev => prev.filter(id => id !== concertId));
      }
    } catch (error) {
      console.error('操作失败:', error);
    }
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return {
      month: (date.getMonth() + 1).toString().padStart(2, '0'),
      day: date.getDate().toString().padStart(2, '0'),
      year: date.getFullYear()
    };
  };

  return (
    <div className="main-content">
      <h2 style={{ color: '#333', marginBottom: '20px' }}>🎵 演唱会</h2>

      <div style={{ display: 'flex', gap: '15px', marginBottom: '20px', flexWrap: 'wrap' }}>
        <div className="form-group" style={{ marginBottom: 0, minWidth: '200px' }}>
          <label>按艺人筛选</label>
          <select
            value={selectedArtist}
            onChange={(e) => setSelectedArtist(e.target.value)}
          >
            <option value="">全部艺人</option>
            {artists.map((artist) => (
              <option key={artist.id} value={artist.id}>{artist.name}</option>
            ))}
          </select>
        </div>

        <div className="form-group" style={{ marginBottom: 0, minWidth: '200px' }}>
          <label>按城市筛选</label>
          <select
            value={selectedCity}
            onChange={(e) => setSelectedCity(e.target.value)}
          >
            <option value="">全部城市</option>
            {cities.map((c) => (
              <option key={c.city} value={c.city}>{c.city}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: '#888' }}>
          <div style={{ fontSize: '48px', marginBottom: '20px' }}>🎵</div>
          <div>加载中...</div>
        </div>
      ) : (
        <div>
          {concerts.length === 0 ? (
            <div className="empty-state">
              <div style={{ fontSize: '64px', marginBottom: '20px', opacity: 0.5 }}>🎵</div>
              <h3 style={{ marginBottom: '10px' }}>暂无演唱会</h3>
              <p>换个筛选条件试试吧</p>
            </div>
          ) : (
            <div className="concerts-grid">
              {concerts.map((concert) => {
                const date = formatDate(concert.concert_date);
                const isWished = wishedIds.includes(concert.id);
                return (
                  <div key={concert.id} className="concert-card">
                    <div className="concert-card-header">
                      <div className="concert-card-date">
                        <div style={{ fontSize: '24px', fontWeight: 'bold' }}>{date.day}</div>
                        <div style={{ fontSize: '12px' }}>{date.month}月</div>
                        <div style={{ fontSize: '10px', opacity: 0.8 }}>{date.year}</div>
                      </div>
                      <div className="concert-card-title">
                        <h3>{concert.title}</h3>
                        <span style={{ color: '#e74c3c', fontWeight: '500' }}>{concert.artist_name}</span>
                      </div>
                    </div>
                    <div className="concert-card-body">
                      <p>🏟️ {concert.venue}</p>
                      <p>📍 {concert.city}</p>
                    </div>
                    <div className="concert-card-footer">
                      <button
                        className={`btn btn-sm ${isWished ? 'btn-wished' : 'btn-outline-wish'}`}
                        onClick={(e) => toggleWish(concert.id, e)}
                      >
                        {isWished ? '💖 已想去' : '🤍 想去'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default Concerts;
