import React, { useEffect, useState } from 'react';
import VideoPlayer from './components/VideoPlayer';

const ITEMS_PER_PAGE = 20;

// Tạo dãy số trang rút gọn khi tổng số trang lớn
const getPageNumbers = (current, total) => {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 3) {
    return [1, 2, 3, 4, 'ellipsis-right', total];
  }
  if (current >= total - 2) {
    return [1, 'ellipsis-left', total - 3, total - 2, total - 1, total];
  }
  return [1, 'ellipsis-left', current - 1, current, current + 1, 'ellipsis-right', total];
};

export default function App() {
  const [animes, setAnimes] = useState([]);
  const [genres, setGenres] = useState([]);
  const [selectedGenre, setSelectedGenre] = useState('');
  const [selectedAnime, setSelectedAnime] = useState(null);
  const [currentEpisode, setCurrentEpisode] = useState(null);
  const [search, setSearch] = useState('');

  // Phân trang & Nút cuộn lên đầu trang
  const [currentPage, setCurrentPage] = useState(1);
  const [jumpPage, setJumpPage] = useState('');
  const [showScrollTop, setShowScrollTop] = useState(false);

  // Auth & Navigation
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('token') || '');
  const [authModal, setAuthModal] = useState(null);
  const [authForm, setAuthForm] = useState({ username: '', email: '', password: '' });
  const [authError, setAuthError] = useState('');
  const [view, setView] = useState('home');

  // Admin states
  const [stats, setStats] = useState({ total_animes: 0, total_episodes: 0, total_users: 0, total_genres: 0 });
  const [syncPage, setSyncPage] = useState(1);
  const [syncing, setSyncing] = useState(false);
  const [newAnime, setNewAnime] = useState({ title: '', description: '', thumbnail_url: '', release_year: 2026, status: 'Ongoing', genre_names: '' });
  const [newEpisode, setNewEpisode] = useState({ anime_id: '', episode_number: 1, title: '', video_url: '' });

  const fetchGenres = async () => {
    const res = await fetch('/api/genres');
    if (res.ok) setGenres((await res.json()) || []);
  };

  const fetchAnimes = async (keyword = search, genreSlug = selectedGenre) => {
    const params = new URLSearchParams();
    if (keyword) params.append('q', keyword);
    if (genreSlug) params.append('genre', genreSlug);
    const res = await fetch(`/api/animes?${params.toString()}`);
    if (res.ok) setAnimes((await res.json()) || []);
  };

  const fetchAdminStats = async () => {
    if (!token) return;
    const res = await fetch('/api/admin/stats', { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) setStats(await res.json());
  };

  useEffect(() => {
    fetchGenres();
    fetchAnimes('', '');
  }, []);

  useEffect(() => {
    if (view === 'admin' && user?.role === 'admin') {
      fetchAdminStats();
      fetchAnimes('', '');
    }
  }, [view, user]);

  // Theo dõi vị trí cuộn để hiện/ẩn nút lên đầu trang
  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 350);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Tính toán phân trang cho Landing Page
  const totalPages = Math.max(1, Math.ceil(animes.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * ITEMS_PER_PAGE;
  const paginatedAnimes = animes.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const goToPage = (page) => {
    const nextPage = Math.max(1, Math.min(totalPages, page));
    setCurrentPage(nextPage);
    scrollToTop();
  };

  const handleJumpSubmit = (e) => {
    e.preventDefault();
    const parsed = parseInt(jumpPage, 10);
    if (!Number.isNaN(parsed)) {
      goToPage(parsed);
    }
    setJumpPage('');
  };

  const handleGenreClick = (slug) => {
    const nextSlug = selectedGenre === slug ? '' : slug;
    setSelectedGenre(nextSlug);
    setSelectedAnime(null);
    setCurrentPage(1);
    fetchAnimes(search, nextSlug);
    scrollToTop();
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    const endpoint = authModal === 'login' ? '/api/login' : '/api/register';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(authForm)
    });
    const data = await res.json();
    if (!res.ok) return setAuthError(data.error || 'Có lỗi xảy ra');
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
    setAuthModal(null);
    setAuthForm({ username: '', email: '', password: '' });
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken('');
    setUser(null);
    setView('home');
  };

  const selectAnime = async (id) => {
    const res = await fetch(`/api/animes/${id}`);
    const data = await res.json();
    setSelectedAnime(data);
    setCurrentEpisode(data.episodes?.length > 0 ? data.episodes[0] : null);
    scrollToTop();
  };

  const handleSyncData = async () => {
    setSyncing(true);
    try {
      const res = await fetch('/api/admin/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ page: Number(syncPage) })
      });
      const data = await res.json();
      alert(data.message || data.error);
      setSyncPage((p) => Number(p) + 1);
      fetchAnimes('', '');
      fetchGenres();
      fetchAdminStats();
    } finally {
      setSyncing(false);
    }
  };

  const handleAddAnime = async (e) => {
    e.preventDefault();
    const res = await fetch('/api/admin/animes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...newAnime, release_year: Number(newAnime.release_year) })
    });
    if (res.ok) {
      setNewAnime({ title: '', description: '', thumbnail_url: '', release_year: 2026, status: 'Ongoing', genre_names: '' });
      fetchAnimes('', '');
      fetchGenres();
      fetchAdminStats();
      alert('Đã thêm Anime!');
    }
  };

  const handleDeleteAnime = async (id) => {
    if (!confirm('Xóa bộ anime này?')) return;
    await fetch(`/api/admin/animes/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    fetchAnimes('', '');
    fetchAdminStats();
  };

  const handleAddEpisode = async (e) => {
    e.preventDefault();
    if (!newEpisode.anime_id) return alert('Chọn Anime');
    const res = await fetch('/api/admin/episodes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        ...newEpisode,
        anime_id: Number(newEpisode.anime_id),
        episode_number: Number(newEpisode.episode_number)
      })
    });
    if (res.ok) {
      setNewEpisode({ ...newEpisode, episode_number: Number(newEpisode.episode_number) + 1, title: '', video_url: '' });
      fetchAnimes('', '');
      fetchAdminStats();
      alert('Đã thêm tập!');
    }
  };

  const featuredAnime = animes.length > 0 ? animes[0] : null;

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 font-sans selection:bg-indigo-500 selection:text-white">
      {/* ================= NAVBAR ================= */}
      <header className="bg-[#070b14]/80 backdrop-blur-xl border-b border-white/5 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <button
              onClick={() => {
                setView('home');
                setSelectedAnime(null);
                setSelectedGenre('');
                setSearch('');
                setCurrentPage(1);
                fetchAnimes('', '');
                scrollToTop();
              }}
              className="flex items-center gap-2 group"
            >
              <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-indigo-500/30 font-black text-slate-950 text-sm">
                A
              </span>
              <span className="text-xl font-extrabold tracking-tight bg-gradient-to-r from-white to-slate-300 bg-clip-text text-transparent">
                ANIME<span className="text-indigo-400">STREAM</span>
              </span>
            </button>

            {view === 'home' && (
              <div className="hidden md:flex items-center relative">
                <svg className="w-4 h-4 text-slate-400 absolute left-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
                </svg>
                <input
                  type="text"
                  placeholder="Tìm kiếm anime, hoạt hình..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setSelectedAnime(null);
                    setCurrentPage(1);
                    fetchAnimes(e.target.value, selectedGenre);
                  }}
                  className="bg-slate-900/90 border border-white/10 rounded-full pl-9 pr-4 py-1.5 text-sm w-64 focus:w-80 transition-all focus:outline-none focus:border-indigo-500 placeholder:text-slate-500"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {user ? (
              <>
                {user.role === 'admin' && (
                  <button
                    onClick={() => setView(view === 'admin' ? 'home' : 'admin')}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                      view === 'admin'
                        ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/20'
                        : 'bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25'
                    }`}
                  >
                    {view === 'admin' ? '← Về Trang Chủ' : '⚙ Quản Trị'}
                  </button>
                )}
                <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-white/10">
                  <div className="w-7 h-7 rounded-full bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-xs font-bold text-indigo-300">
                    {user.username.charAt(0).toUpperCase()}
                  </div>
                  <span className="text-sm font-medium text-slate-200">{user.username}</span>
                </div>
                <button
                  onClick={handleLogout}
                  className="px-3 py-1.5 rounded-full text-xs font-medium bg-white/5 hover:bg-white/10 text-slate-300 transition"
                >
                  Đăng xuất
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => { setAuthModal('login'); setAuthError(''); }}
                  className="px-4 py-1.5 rounded-full text-sm font-medium text-slate-200 hover:bg-white/5 transition"
                >
                  Đăng nhập
                </button>
                <button
                  onClick={() => { setAuthModal('register'); setAuthError(''); }}
                  className="px-4 py-1.5 rounded-full text-sm font-semibold bg-gradient-to-r from-indigo-600 to-cyan-500 hover:opacity-90 shadow-lg shadow-indigo-500/25 transition"
                >
                  Đăng ký
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* ================= MAIN CONTENT ================= */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {view === 'admin' && user?.role === 'admin' ? (
          /* ================= ADMIN DASHBOARD ================= */
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/70 border border-white/10 p-5 rounded-2xl">
              <div>
                <h2 className="text-2xl font-bold text-white">Bảng Điều Khiển Admin</h2>
                <p className="text-slate-400 text-sm mt-0.5">Quản lý kho phim, tập phát sóng và đồng bộ dữ liệu tự động.</p>
              </div>
              <div className="flex items-center gap-2 bg-slate-950 border border-emerald-500/30 p-1.5 rounded-xl">
                <span className="text-xs text-slate-400 pl-2">Trang:</span>
                <input
                  type="number"
                  min="1"
                  value={syncPage}
                  onChange={(e) => setSyncPage(e.target.value)}
                  className="w-14 bg-slate-900 border border-white/10 rounded-lg px-2 py-1 text-sm text-center"
                />
                <button
                  onClick={handleSyncData}
                  disabled={syncing}
                  className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-1.5 rounded-lg text-sm font-semibold transition"
                >
                  {syncing ? 'Đang kéo...' : '⚡ Sync Dữ Liệu'}
                </button>
              </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Tổng Bộ Anime', val: stats.total_animes, color: 'text-indigo-400' },
                { label: 'Tổng Tập Phim', val: stats.total_episodes, color: 'text-cyan-400' },
                { label: 'Thể Loại', val: stats.total_genres, color: 'text-amber-400' },
                { label: 'Thành Viên', val: stats.total_users, color: 'text-emerald-400' },
              ].map((s, i) => (
                <div key={i} className="bg-slate-900/70 border border-white/10 p-5 rounded-2xl">
                  <p className="text-slate-400 text-xs uppercase tracking-wider font-medium">{s.label}</p>
                  <p className={`text-3xl font-extrabold mt-2 ${s.color}`}>{s.val}</p>
                </div>
              ))}
            </div>

            {/* Forms */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={handleAddAnime} className="bg-slate-900/70 border border-white/10 p-6 rounded-2xl space-y-3">
                <h3 className="text-lg font-bold text-indigo-300">+ Thêm Anime Thủ Công</h3>
                <input required placeholder="Tên Anime" value={newAnime.title} onChange={(e) => setNewAnime({ ...newAnime, title: e.target.value })} className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-indigo-500" />
                <input required placeholder="Link ảnh bìa (URL)" value={newAnime.thumbnail_url} onChange={(e) => setNewAnime({ ...newAnime, thumbnail_url: e.target.value })} className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-indigo-500" />
                <input placeholder="Thể loại (VD: Hành Động, Phiêu Lưu)" value={newAnime.genre_names} onChange={(e) => setNewAnime({ ...newAnime, genre_names: e.target.value })} className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-indigo-500" />
                <div className="grid grid-cols-2 gap-3">
                  <input type="number" placeholder="Năm" value={newAnime.release_year} onChange={(e) => setNewAnime({ ...newAnime, release_year: e.target.value })} className="bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm" />
                  <select value={newAnime.status} onChange={(e) => setNewAnime({ ...newAnime, status: e.target.value })} className="bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm">
                    <option value="Ongoing">Ongoing</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
                <textarea rows="2" placeholder="Mô tả nội dung..." value={newAnime.description} onChange={(e) => setNewAnime({ ...newAnime, description: e.target.value })} className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-indigo-500" />
                <button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-500 py-2.5 rounded-xl text-sm font-semibold transition">Lưu Anime</button>
              </form>

              <form onSubmit={handleAddEpisode} className="bg-slate-900/70 border border-white/10 p-6 rounded-2xl space-y-3">
                <h3 className="text-lg font-bold text-cyan-300">+ Thêm Tập Phim Mới</h3>
                <select required value={newEpisode.anime_id} onChange={(e) => setNewEpisode({ ...newEpisode, anime_id: e.target.value })} className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm">
                  <option value="">-- Chọn bộ Anime --</option>
                  {animes.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
                </select>
                <div className="grid grid-cols-3 gap-3">
                  <input required type="number" placeholder="Tập số" value={newEpisode.episode_number} onChange={(e) => setNewEpisode({ ...newEpisode, episode_number: e.target.value })} className="bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm" />
                  <input required placeholder="Tên tập" value={newEpisode.title} onChange={(e) => setNewEpisode({ ...newEpisode, title: e.target.value })} className="col-span-2 bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm" />
                </div>
                <input required placeholder="Link Video (.m3u8 hoặc .mp4)" value={newEpisode.video_url} onChange={(e) => setNewEpisode({ ...newEpisode, video_url: e.target.value })} className="w-full bg-slate-950 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-cyan-500" />
                <button type="submit" className="w-full bg-cyan-600 hover:bg-cyan-500 py-2.5 rounded-xl text-sm font-semibold transition">Thêm Tập Phim</button>
              </form>
            </div>

            {/* Table */}
            <div className="bg-slate-900/70 border border-white/10 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-950/60 text-slate-400 text-xs uppercase">
                    <tr>
                      <th className="px-5 py-3.5">Tên Anime</th>
                      <th className="px-5 py-3.5">Thể loại</th>
                      <th className="px-5 py-3.5">Số tập</th>
                      <th className="px-5 py-3.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {animes.map((a) => (
                      <tr key={a.id} className="hover:bg-white/[0.02]">
                        <td className="px-5 py-3 font-medium text-white">{a.title}</td>
                        <td className="px-5 py-3 text-xs text-slate-400">{a.genres?.map(g => g.name).join(', ') || '-'}</td>
                        <td className="px-5 py-3 text-cyan-400 font-medium">{a.episodes?.length || 0} tập</td>
                        <td className="px-5 py-3 text-right">
                          <button onClick={() => handleDeleteAnime(a.id)} className="px-3 py-1 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 text-xs font-medium transition">Xóa</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : selectedAnime ? (
          /* ================= TRANG XEM PHIM (2 CỘT) ================= */
          <div className="space-y-6">
            <button
              onClick={() => setSelectedAnime(null)}
              className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-indigo-400 transition"
            >
              ← Quay lại danh sách phim
            </button>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Cột trái: Video Player + Thông tin */}
              <div className="lg:col-span-2 space-y-5">
                {currentEpisode ? (
                  <VideoPlayer src={currentEpisode.video_url} />
                ) : (
                  <div className="aspect-video bg-slate-900 rounded-2xl border border-white/10 flex items-center justify-center text-slate-400">
                    Chưa có tập phim nào.
                  </div>
                )}

                <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-2xl font-bold text-white">{selectedAnime.title}</h2>
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                      {selectedAnime.status} • {selectedAnime.release_year}
                    </span>
                  </div>

                  {currentEpisode && (
                    <p className="text-indigo-400 text-sm font-medium mt-2">
                      ▶ Đang phát: {currentEpisode.title}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {selectedAnime.genres?.map((g) => (
                      <button
                        key={g.id}
                        onClick={() => handleGenreClick(g.slug)}
                        className="px-2.5 py-1 bg-white/5 hover:bg-indigo-500/20 text-slate-300 hover:text-indigo-300 border border-white/10 rounded-lg text-xs transition"
                      >
                        {g.name}
                      </button>
                    ))}
                  </div>

                  <p className="text-slate-400 mt-4 text-sm leading-relaxed">
                    {selectedAnime.description || 'Chưa có mô tả cho bộ phim này.'}
                  </p>
                </div>
              </div>

              {/* Cột phải: Danh sách tập cuộn gọn */}
              <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-5 flex flex-col max-h-[600px]">
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/10">
                  <h3 className="font-bold text-white">Danh sách tập</h3>
                  <span className="text-xs text-slate-400">{selectedAnime.episodes?.length || 0} tập</span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-3 gap-2 overflow-y-auto pr-1">
                  {selectedAnime.episodes?.map((ep) => (
                    <button
                      key={ep.id}
                      onClick={() => setCurrentEpisode(ep)}
                      className={`py-2.5 px-2 rounded-xl text-xs font-semibold transition border ${
                        currentEpisode?.id === ep.id
                          ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg shadow-indigo-500/30'
                          : 'bg-slate-950/70 hover:bg-slate-800 text-slate-300 border-white/5'
                      }`}
                    >
                      Tập {ep.episode_number}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* ================= TRANG CHỦ ================= */
          <div className="space-y-8">
            {/* Hero Banner nổi bật (chỉ hiện ở trang 1 khi không tìm kiếm/lọc) */}
            {featuredAnime && !search && !selectedGenre && safePage === 1 && (
              <div className="relative rounded-3xl overflow-hidden border border-white/10 min-h-[340px] sm:min-h-[400px] flex items-end bg-slate-900">
                <img
                  src={featuredAnime.thumbnail_url}
                  alt={featuredAnime.title}
                  className="absolute inset-0 w-full h-full object-cover opacity-50 scale-105 blur-[1px]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#070b14] via-[#070b14]/70 to-transparent" />
                <div className="relative z-10 p-6 sm:p-10 max-w-2xl space-y-4">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-indigo-500 text-white">
                      Nổi bật
                    </span>
                    <span className="text-xs text-slate-300 font-medium">
                      {featuredAnime.release_year} • {featuredAnime.episodes?.length || 0} Tập
                    </span>
                  </div>
                  <h2 className="text-3xl sm:text-4xl font-black text-white leading-tight drop-shadow">
                    {featuredAnime.title}
                  </h2>
                  <p className="text-slate-300 text-sm line-clamp-2">
                    {featuredAnime.description || 'Khám phá ngay bộ anime hấp dẫn nhất đang được cập nhật liên tục với chất lượng HD.'}
                  </p>
                  <div className="flex flex-wrap gap-3 pt-1">
                    <button
                      onClick={() => selectAnime(featuredAnime.id)}
                      className="px-6 py-2.5 rounded-full bg-white text-slate-950 font-bold text-sm hover:bg-indigo-100 transition shadow-xl flex items-center gap-2"
                    >
                      <span>▶</span> Xem ngay
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Thanh lọc Thể Loại cuộn ngang mượt */}
            {genres.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                <button
                  onClick={() => handleGenreClick('')}
                  className={`shrink-0 px-4 py-1.5 rounded-full text-xs font-semibold transition border ${
                    selectedGenre === ''
                      ? 'bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-500/20'
                      : 'bg-slate-900/80 text-slate-300 border-white/10 hover:border-white/25'
                  }`}
                >
                  Tất cả
                </button>
                {genres.map((g) => (
                  <button
                    key={g.id}
                    onClick={() => handleGenreClick(g.slug)}
                    className={`shrink-0 px-4 py-1.5 rounded-full text-xs font-semibold transition border ${
                      selectedGenre === g.slug
                        ? 'bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-500/20'
                        : 'bg-slate-900/80 text-slate-300 border-white/10 hover:border-white/25'
                    }`}
                  >
                    {g.name}
                  </button>
                ))}
              </div>
            )}

            {/* Lưới Danh Sách Phim */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <span className="w-1.5 h-5 rounded-full bg-indigo-500" />
                  {selectedGenre
                    ? `Thể loại: ${genres.find((g) => g.slug === selectedGenre)?.name || selectedGenre}`
                    : search
                    ? `Kết quả tìm kiếm: "${search}"`
                    : 'Mới cập nhật'}
                </h3>
                {animes.length > 0 && (
                  <span className="text-xs text-slate-400">
                    Hiển thị {startIndex + 1}–{Math.min(startIndex + ITEMS_PER_PAGE, animes.length)} / {animes.length} bộ phim (Trang {safePage}/{totalPages})
                  </span>
                )}
              </div>

              {animes.length === 0 ? (
                <div className="text-center py-16 text-slate-500 bg-slate-900/40 rounded-2xl border border-white/5">
                  Không tìm thấy bộ phim nào phù hợp.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
                    {paginatedAnimes.map((anime) => (
                      <div
                        key={anime.id}
                        onClick={() => selectAnime(anime.id)}
                        className="group cursor-pointer flex flex-col"
                      >
                        <div className="relative aspect-[2/3] rounded-2xl overflow-hidden bg-slate-900 border border-white/10 group-hover:border-indigo-500/70 transition-all duration-300 shadow-lg">
                          <img
                            src={anime.thumbnail_url}
                            alt={anime.title}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                          />
                          <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-md text-[11px] font-bold text-white border border-white/10">
                            {anime.episodes?.length || 0} Tập
                          </span>
                          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition duration-300 flex items-center justify-center">
                            <div className="w-12 h-12 rounded-full bg-indigo-600 flex items-center justify-center text-white text-lg shadow-xl shadow-indigo-600/40 scale-75 group-hover:scale-100 transition duration-300">
                              ▶
                            </div>
                          </div>
                        </div>

                        <div className="pt-3 px-0.5">
                          <h4 className="font-semibold text-sm text-slate-100 line-clamp-1 group-hover:text-indigo-400 transition">
                            {anime.title}
                          </h4>
                          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
                            <span>{anime.release_year}</span>
                            <span className={anime.status === 'Completed' ? 'text-emerald-400' : 'text-amber-400'}>
                              {anime.status}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Thanh phân trang */}
                  {totalPages > 1 && (
                    <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
                      <nav aria-label="Phân trang" className="flex flex-wrap items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => goToPage(safePage - 1)}
                          disabled={safePage === 1}
                          className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900/90 border border-white/10 text-slate-200 hover:border-indigo-500/60 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-white/10 transition"
                        >
                          ← Trước
                        </button>

                        {getPageNumbers(safePage, totalPages).map((item) =>
                          typeof item === 'string' ? (
                            <span key={item} className="px-2 py-2 text-xs text-slate-500 select-none">
                              …
                            </span>
                          ) : (
                            <button
                              key={item}
                              type="button"
                              onClick={() => goToPage(item)}
                              aria-current={safePage === item ? 'page' : undefined}
                              className={`min-w-[36px] px-3 py-2 rounded-xl text-xs font-semibold transition border ${
                                safePage === item
                                  ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg shadow-indigo-500/30'
                                  : 'bg-slate-900/90 text-slate-300 border-white/10 hover:border-indigo-500/60 hover:text-white'
                              }`}
                            >
                              {item}
                            </button>
                          )
                        )}

                        <button
                          type="button"
                          onClick={() => goToPage(safePage + 1)}
                          disabled={safePage === totalPages}
                          className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900/90 border border-white/10 text-slate-200 hover:border-indigo-500/60 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-white/10 transition"
                        >
                          Sau →
                        </button>
                      </nav>

                      <form onSubmit={handleJumpSubmit} className="flex items-center gap-2 text-xs text-slate-400">
                        <span>Đi tới trang:</span>
                        <input
                          type="number"
                          min="1"
                          max={totalPages}
                          value={jumpPage}
                          onChange={(e) => setJumpPage(e.target.value)}
                          placeholder={`${safePage}`}
                          className="w-16 bg-slate-900 border border-white/10 rounded-xl px-2.5 py-2 text-center text-slate-100 focus:outline-none focus:border-indigo-500"
                        />
                        <button
                          type="submit"
                          className="px-3 py-2 rounded-xl bg-white/10 hover:bg-indigo-600 text-slate-100 font-semibold transition"
                        >
                          Đi
                        </button>
                      </form>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Footer tối giản */}
      <footer className="border-t border-white/5 mt-16 py-6 text-center text-xs text-slate-500">
        ANIME STREAM • Xây dựng với React, Golang & MySQL
      </footer>

      {/* ================= NÚT LÊN ĐẦU TRANG ================= */}
      <button
        type="button"
        onClick={scrollToTop}
        aria-label="Lên đầu trang"
        title="Lên đầu trang"
        className={`fixed bottom-6 right-6 z-40 w-11 h-11 rounded-full bg-gradient-to-br from-indigo-600 to-cyan-500 text-white shadow-xl shadow-indigo-500/30 border border-white/20 flex items-center justify-center hover:scale-110 active:scale-95 transition-all duration-300 ${
          showScrollTop
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
        </svg>
      </button>

      {/* ================= MODAL AUTH ================= */}
      {authModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <form onSubmit={handleAuthSubmit} className="bg-slate-900 border border-white/10 rounded-3xl p-7 w-full max-w-sm space-y-4 shadow-2xl">
            <div className="flex justify-between items-center">
              <h3 className="text-xl font-bold text-white">{authModal === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</h3>
              <button type="button" onClick={() => setAuthModal(null)} className="w-8 h-8 rounded-full hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center">✕</button>
            </div>
            {authError && <p className="text-rose-400 text-xs bg-rose-500/10 border border-rose-500/20 p-2.5 rounded-xl">{authError}</p>}
            {authModal === 'register' && (
              <input required placeholder="Tên hiển thị (Username)" value={authForm.username} onChange={(e) => setAuthForm({ ...authForm, username: e.target.value })} className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-indigo-500" />
            )}
            <input required type="email" placeholder="Email" value={authForm.email} onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-indigo-500" />
            <input required type="password" placeholder="Mật khẩu" value={authForm.password} onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} className="w-full bg-slate-950 border border-white/10 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-indigo-500" />
            <button type="submit" className="w-full bg-gradient-to-r from-indigo-600 to-cyan-500 hover:opacity-90 py-2.5 rounded-xl text-sm font-bold shadow-lg shadow-indigo-500/25 transition">
              {authModal === 'login' ? 'Đăng nhập ngay' : 'Đăng ký'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
