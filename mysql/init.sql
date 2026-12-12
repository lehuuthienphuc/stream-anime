CREATE DATABASE IF NOT EXISTS anime_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE anime_db;

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) NOT NULL UNIQUE,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS animes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    thumbnail_url VARCHAR(500),
    release_year INT,
    status VARCHAR(50) DEFAULT 'Ongoing',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS episodes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    anime_id INT NOT NULL,
    episode_number INT NOT NULL,
    title VARCHAR(255),
    video_url VARCHAR(500) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (anime_id) REFERENCES animes(id) ON DELETE CASCADE
);

-- Tài khoản Admin mặc định: email = admin@anime.local | pass = admin123
INSERT INTO users (username, email, password_hash, role) VALUES
('SuperAdmin', 'admin@anime.local', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'admin');

-- Dữ liệu Anime mẫu
INSERT INTO animes (title, description, thumbnail_url, release_year, status) VALUES
('Frieren: Beyond Journey\'s End', 'Hành trình tiếp nối của pháp sư Frieren sau khi đánh bại Ma Vương.', 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=500', 2023, 'Completed'),
('Solo Leveling', 'Sung Jin-Woo từ thợ săn yếu nhất nhân loại vươn lên đỉnh cao.', 'https://images.unsplash.com/photo-1618336753974-aae8e04506aa?w=500', 2024, 'Ongoing');

INSERT INTO episodes (anime_id, episode_number, title, video_url) VALUES
(1, 1, 'Tập 1: Điểm kết thúc của cuộc phiêu lưu', 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8'),
(1, 2, 'Tập 2: Không nhất thiết phải là phép thuật', 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8'),
(2, 1, 'Tập 1: Tôi đã quen với việc này rồi', 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8');
