# ANIME STREAM

Nền tảng xem phim Anime/Hoạt hình Full-stack xây dựng bằng **React + Vite + Tailwind CSS**, **Golang (Gin + GORM)**, **MySQL 8.0**, đóng gói toàn bộ bằng **Docker Compose** và đứng sau **Nginx Reverse Proxy** (tích hợp Rate Limiting, Micro-caching, Gzip và Security Headers).

---

## Mục lục

- [Tính năng chính](#tính-năng-chính)
- [Kiến trúc hệ thống & Công nghệ](#kiến-trúc-hệ-thống--công-nghệ)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Thiết kế cơ sở dữ liệu (MySQL)](#thiết-kế-cơ-sở-dữ-liệu-mysql)
- [Tài liệu REST API](#tài-liệu-rest-api)
- [Bảo mật & Tối ưu hiệu năng](#bảo-mật--tối-ưu-hiệu-năng)
- [Cài đặt & Chạy Local](#cài-đặt--chạy-local)
- [Triển khai lên VPS Ubuntu (IPv4 Public)](#triển-khai-lên-vps-ubuntu-ipv4-public)
- [Kiểm thử hệ thống](#kiểm-thử-hệ-thống)
- [Quy trình Git & Cập nhật code](#quy-trình-git--cập-nhật-code)
- [Xử lý lỗi thường gặp (Troubleshooting)](#xử-lý-lỗi-thường-gặp-troubleshooting)
- [Hướng phát triển tiếp theo](#hướng-phát-triển-tiếp-theo)

---

## Tính năng chính

### Người dùng (Client)
- **Trang chủ hiện đại:** Navbar kính mờ (`backdrop-blur`), Hero Banner phim nổi bật (tự ẩn khi tìm kiếm/lọc), lưới card phim responsive (2–5 cột) kèm badge số tập.
- **Tìm kiếm & Lọc thể loại:** Tìm kiếm theo tên phim và lọc theo thanh thẻ thể loại (`genres`) cuộn ngang.
- **Trình phát video 2 cột:** Hỗ trợ luồng **HLS (`.m3u8`)** qua `hls.js` (tự fallback native HLS trên Safari) và file **MP4**, danh sách tập cuộn gọn bên phải.
- **Xác thực JWT:** Đăng ký / Đăng nhập tài khoản, mã hóa mật khẩu bằng `bcrypt`, lưu token vào `localStorage`.

### Quản trị viên (Admin Dashboard)
- **Thống kê tổng quan:** Hiển thị tổng số Anime, tổng Tập phim, Thể loại và Thành viên.
- **Đồng bộ dữ liệu hàng loạt (Sync):** Gọi trực tiếp API nguồn phim hoạt hình (`phimapi.com`) theo số trang để tự động lấy thông tin phim, ảnh bìa, thể loại tiếng Việt và link stream `.m3u8` từng tập (tự bỏ qua phim trùng `slug`).
- **Quản lý thủ công:** Thêm Anime mới (nhập thể loại phân cách bằng dấu phẩy), thêm Tập phim mới (`.m3u8`/`.mp4`) và xóa Anime.

---

## Kiến trúc hệ thống & Công nghệ

```text
Người dùng / Trình duyệt
          │
          ▼  HTTP :80 (VPS) / :8081 (Local)
┌─────────────────────────────────────────────────┐
│              anime_nginx (Reverse Proxy)        │
│  Rate Limit • Micro-cache (15s) • Gzip • Header │
└───────────────┬───────────────────┬─────────────┘
                │ / , /assets/      │ /api/
                ▼                   ▼
┌───────────────────────┐   ┌───────────────────────────────┐
│    anime_frontend     │   │         anime_backend         │
│ React 18 + Vite 6     │   │ Golang 1.23 (Gin + GORM)      │
│ Tailwind CSS + HLS.js │   │ JWT (HS256) + bcrypt          │
│ (Serve qua Nginx)     │   │ Sync worker -> phimapi.com    │
└───────────────────────┘   └───────────────┬───────────────┘
                                            │ TCP :3306
                                            ▼
                            ┌───────────────────────────────┐
                            │         anime_mysql           │
                            │ MySQL 8.0 (utf8mb4)           │
                            │ Volume: mysql_data            │
                            └───────────────────────────────┘
                   Mạng nội bộ Docker: anime_net
```

| Thành phần | Công nghệ / Phiên bản | Vai trò |
| :--- | :--- | :--- |
| **Frontend** | React `18.3.1`, Vite `6.0.1`, Tailwind CSS `3.4.15`, `hls.js` `^1.5.17` | Giao diện web, trình phát `.m3u8`/`.mp4`, build tĩnh serve qua `nginx:alpine` |
| **Backend** | Golang `1.23`, Gin `1.10.0`, GORM `1.25.12`, `golang-jwt/jwt/v5`, `bcrypt` | REST API, xác thực/phân quyền JWT, đồng bộ dữ liệu anime |
| **Database** | MySQL `8.0` (`utf8mb4_unicode_ci`) | Lưu trữ người dùng, anime, tập phim và quan hệ thể loại |
| **Gateway / Proxy** | Nginx (`alpine`) | Cổng vào duy nhất, định tuyến `/` và `/api/`, chống spam, cache, nén Gzip |
| **Đóng gói** | Docker & Docker Compose | Multi-stage build image nhẹ, cách ly mạng nội bộ `anime_net` |

---

## Cấu trúc thư mục

```text
anime-stream/
├── .env                        # Biến môi trường bí mật (KHÔNG commit lên Git)
├── .gitignore                  # Chặn đẩy .env, node_modules, dist, *.tar.gz
├── README.md                   # Tài liệu dự án
├── docker-compose.yml          # Điều phối 4 service: mysql, backend, frontend, nginx
├── nginx/
│   └── default.conf            # Cấu hình reverse proxy, rate limit, cache, security
├── mysql/
│   └── init.sql                # Script khởi tạo schema & dữ liệu mẫu lần đầu
├── backend/
│   ├── Dockerfile              # Multi-stage build (golang:1.23-alpine -> alpine)
│   ├── go.mod                  # Khai báo module & dependency Go
│   └── main.go                 # Toàn bộ REST API, Middleware JWT & Sync phimapi
└── frontend/
    ├── Dockerfile              # Multi-stage build (node:20-alpine -> nginx:alpine)
    ├── index.html              # Điểm gắn ứng dụng React
    ├── package.json            # Dependency & scripts npm
    ├── postcss.config.js       # Cấu hình PostCSS
    ├── tailwind.config.js      # Cấu hình Tailwind CSS
    ├── vite.config.js          # Tắt sourcemap, minify esbuild, drop console/debugger
    └── src/
        ├── index.css           # Tailwind directives & custom scrollbar
        ├── main.jsx            # Khởi chạy ReactDOM
        ├── App.jsx             # Trang chủ, lọc thể loại, xem phim, auth modal, admin UI
        └── components/
            └── VideoPlayer.jsx # Component phát video HLS (.m3u8) & MP4
```

---

## Thiết kế cơ sở dữ liệu (MySQL)

Database: `anime_db` (`utf8mb4` / `utf8mb4_unicode_ci`).

| Bảng | Các cột chính | Mô tả & Ràng buộc |
| :--- | :--- | :--- |
| `users` | `id`, `username`, `email`, `password_hash`, `role`, `created_at` | `username` và `email` UNIQUE; `role` mặc định `'user'` hoặc `'admin'` |
| `animes` | `id`, `title`, `slug`, `description`, `thumbnail_url`, `release_year`, `status`, `created_at` | `slug` UNIQUE để chống trùng lặp khi Sync dữ liệu tự động |
| `episodes` | `id`, `anime_id`, `episode_number`, `title`, `video_url`, `created_at` | Khóa ngoại `anime_id -> animes(id)` (`ON DELETE CASCADE`) |
| `genres` | `id`, `name`, `slug` | `name` và `slug` UNIQUE |
| `anime_genres` | `anime_id`, `genre_id` | Bảng trung gian N-N (`PRIMARY KEY (anime_id, genre_id)`), `ON DELETE CASCADE` |

### SQL Migration bổ sung (nếu `mysql/init.sql` chưa có `genres` và `slug`)

Nếu bạn clone dự án mới và `mysql/init.sql` chỉ mới tạo `users`, `animes` (chưa có `slug`), `episodes`, hãy chạy lệnh sau sau khi container `anime_mysql` khởi động:

```bash
docker exec -i anime_mysql mysql -u anime_user -p anime_db << 'EOF'
CREATE TABLE IF NOT EXISTS genres (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    slug VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS anime_genres (
    anime_id INT NOT NULL,
    genre_id INT NOT NULL,
    PRIMARY KEY (anime_id, genre_id),
    FOREIGN KEY (anime_id) REFERENCES animes(id) ON DELETE CASCADE,
    FOREIGN KEY (genre_id) REFERENCES genres(id) ON DELETE CASCADE
);

ALTER TABLE animes ADD COLUMN slug VARCHAR(255) UNIQUE AFTER title;
EOF
```

> Khuyến nghị: Cập nhật thẳng định nghĩa `slug`, `genres` và `anime_genres` vào file `mysql/init.sql` để các lần triển khai mới tự động đầy đủ bảng ngay khi khởi tạo volume.

---

## Tài liệu REST API

Mọi endpoint đều đi qua Nginx tại tiền tố `/api/`. Các route Admin yêu cầu header:
`Authorization: Bearer <JWT_TOKEN>` với claim `role: "admin"`.

### 1. Xác thực (Public — Không cache, giới hạn 6 req/phút, burst 5)

| Method | Endpoint | Body (JSON) | Response thành công |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/register` | `{ "username", "email", "password" }` | `201` `{ "token", "user" }` (`role: "user"`) |
| `POST` | `/api/login` | `{ "email", "password" }` | `200` `{ "token", "user" }` |

*JWT sử dụng thuật toán `HS256`, thời hạn **72 giờ**, không trả trường `password_hash` (`json:"-"`).*

### 2. Danh mục phim (Public — Micro-cache 15s, giới hạn 10 req/s, burst 20)

| Method | Endpoint | Query / Param | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/genres` | — | Lấy toàn bộ thể loại (sắp xếp `name ASC`) |
| `GET` | `/api/animes` | `?q=<từ_khóa>&genre=<slug>` | Lấy danh sách anime kèm `episodes` & `genres` (sắp xếp `id DESC`) |
| `GET` | `/api/animes/:id` | `:id` | Lấy chi tiết 1 bộ anime kèm `genres` & `episodes` (`episode_number ASC`) |

### 3. Quản trị (Yêu cầu Admin JWT — Không cache, giới hạn 10 req/s, burst 20)

| Method | Endpoint | Body (JSON) | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/stats` | — | Trả `{ total_animes, total_episodes, total_users, total_genres }` |
| `POST` | `/api/admin/sync` | `{ "page": 1 }` | Đồng bộ tối đa 10 bộ hoạt hình từ `phimapi.com` kèm thể loại & link `.m3u8` |
| `POST` | `/api/admin/animes` | `{ "title", "description", "thumbnail_url", "release_year", "status", "genre_names" }` | Thêm anime thủ công (`genre_names` phân cách bằng dấu phẩy) |
| `DELETE` | `/api/admin/animes/:id` | `:id` | Xóa anime (cascade xóa tập phim và liên kết thể loại) |
| `POST` | `/api/admin/episodes` | `{ "anime_id", "episode_number", "title", "video_url" }` | Thêm tập phim mới cho anime đã tồn tại |

---

## Bảo mật & Tối ưu hiệu năng

### Frontend (`frontend/vite.config.js`)
- `sourcemap: false`: Không xuất file `.map`, ngăn khôi phục cây thư mục mã nguồn gốc `src/*.jsx` khi mở DevTools (`F12`).
- `minify: 'esbuild'` & `esbuild.drop: ['console', 'debugger']`: Nén code gọn, loại bỏ log debug trên bản production.
- Container `anime_frontend` chỉ chứa thư mục tĩnh `dist/` sau multi-stage build, không mang theo mã nguồn `src/` hay `node_modules/`.

> Lưu ý: Không thể ẩn 100% mã nguồn Frontend vì trình duyệt cần tải JS/CSS/HTML để hiển thị. Mọi khóa bí mật, logic nghiệp vụ nhạy cảm và kiểm tra phân quyền phải luôn đặt ở Backend.

### Backend (`backend/main.go` & `docker-compose.yml`)
- Bật `GIN_MODE: release` khi chạy thật để tắt log debug.
- Khóa `JWT_SECRET` được đọc từ biến môi trường thông qua file `.env` (không hardcode, không commit lên Git).
- Mật khẩu người dùng băm bằng `bcrypt`.
- HTTP client đồng bộ dữ liệu có timeout `15s` tránh treo goroutine.

### Nginx (`nginx/default.conf`)
- **Chống spam (Rate Limiting):**
  - `/` (`page_limit`): `20r/s`, `burst=40 nodelay`.
  - `/api/` & `/api/admin/` (`api_limit`): `10r/s`, `burst=20 nodelay`.
  - `/api/login` & `/api/register` (`auth_limit`): `6r/m`, `burst=5 nodelay`.
  - Giới hạn `20` kết nối đồng thời/IP (`limit_conn`). Vượt ngưỡng trả HTTP `429`.
- **Tăng tốc reload:**
  - `gzip on` (`gzip_comp_level 5`, `gzip_min_length 256`).
  - Cache trình duyệt `1y` (`Cache-Control: public, immutable`) cho `/assets/` (file JS/CSS đã có mã hash).
  - Micro-cache `15s` cho `GET/HEAD /api/` (`X-Cache-Status: MISS | HIT`); bỏ qua cache cho `/api/login`, `/api/register`, `/api/admin/`.
  - `keepalive 32` tới `backend:8080`.
- **Hardening cơ bản:**
  - `server_tokens off`, `client_max_body_size 1m`, timeout header/body `10s`.
  - Chặn truy cập dotfile (`/.env`, `/.git`, trừ `/.well-known`) và `*.map` (trả `404`).
  - Headers: `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.

---

## Cài đặt & Chạy Local

### 1. Clone dự án

```bash
git clone <URL_REPO_GITHUB_CUA_BAN>
cd anime-stream
```

### 2. Tạo file `.env` và sinh `JWT_SECRET`

```bash
echo "JWT_SECRET=$(openssl rand -hex 32)" > .env
grep -qxF '.env' .gitignore 2>/dev/null || echo ".env" >> .gitignore
```

Kiểm tra `docker-compose.yml` sử dụng biến môi trường trong `backend.environment`:

```yaml
environment:
  GIN_MODE: release
  JWT_SECRET: ${JWT_SECRET}
  DB_HOST: mysql
  DB_PORT: 3306
  DB_USER: anime_user
  DB_PASSWORD: anime_password_123
  DB_NAME: anime_db
```

### 3. Cấu hình cổng Local

- Mặc định trên môi trường test nếu cổng `80` trên máy đã bị chiếm, map cổng Nginx thành `"8081:80"` trong `docker-compose.yml`.
- Nếu cổng `80` trống, có thể để `"80:80"`.

### 4. Khởi chạy bằng Docker Compose

```bash
docker compose up -d --build
docker compose ps
```

Xác nhận cả 4 container (`anime_mysql`, `anime_backend`, `anime_frontend`, `anime_nginx`) ở trạng thái `Up`, sau đó truy cập:
- Local cổng 8081: `http://localhost:8081`
- Local cổng 80: `http://localhost`

### 5. Tài khoản Admin mặc định

- **Email:** `admin@anime.local`
- **Mật khẩu:** `admin123`

> **Cảnh báo bảo mật:** Đổi mật khẩu tài khoản Admin ngay lập tức trước khi mở public trên Internet.

Sau khi đăng nhập Admin, bấm **⚙ Quản Trị** → nhấn **⚡ Sync Dữ Liệu** (Trang `1`, `2`, ...) để kéo dữ liệu anime và danh sách tập `.m3u8` về MySQL.

---

## Triển khai lên VPS Ubuntu (IPv4 Public)

### 1. SSH vào VPS, cài Docker và mở Firewall

```bash
ssh <USER_VPS>@<IPv4_PUBLIC_VPS>
curl -fsSL [https://get.docker.com](https://get.docker.com) | sh
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
```

### 2. Tải mã nguồn về VPS

```bash
git clone <URL_REPO_GITHUB_CUA_BAN>
cd anime-stream
```

### 3. Tạo `.env` riêng & chuẩn bị Production

```bash
echo "JWT_SECRET=$(openssl rand -hex 32)" > .env
sed -i 's/"8081:80"/"80:80"/g' docker-compose.yml
```

> Khuyến nghị: Đổi luôn `MYSQL_ROOT_PASSWORD`, `MYSQL_PASSWORD`, `DB_PASSWORD` sang mật khẩu mạnh trong `.env` / `docker-compose.yml` và đổi mật khẩu tài khoản Admin mặc định.

### 4. Build và khởi chạy

```bash
docker compose up -d --build
docker compose ps
```

Truy cập trực tiếp `http://<IPv4_PUBLIC_VPS>`.

### 5. Gắn tên miền, HTTPS & Cloudflare (Khuyến nghị)

- Trỏ bản ghi `A` của tên miền về `<IPv4_PUBLIC_VPS>`.
- Bật **Cloudflare Proxy (đám mây cam)** để che IPv4 gốc và giảm tải DDoS tầng mạng. Khi dùng Cloudflare, cấu hình thêm `set_real_ip_from` các dải IP của Cloudflare và `real_ip_header CF-Connecting-IP;` trong Nginx để Rate Limit tính theo IP thật của người dùng thay vì IP Cloudflare.
- Cấp chứng chỉ SSL miễn phí bằng **Certbot** hoặc **Nginx Proxy Manager**.

### 6. Cập nhật code sau khi push bản mới lên GitHub

```bash
cd ~/anime-stream
git pull
docker compose up -d --build
docker compose restart nginx
```

---

## Kiểm thử hệ thống

Thay `http://localhost:8081` bằng `http://<IPv4_PUBLIC_VPS>` khi kiểm tra trên VPS.

**1. Kiểm tra `JWT_SECRET` đã nạp vào container backend:**
```bash
docker compose exec backend sh -c 'echo ${#JWT_SECRET}'
# Kết quả đúng: 64
```

**2. Kiểm tra cấu hình Nginx & không lộ source map `.map`:**
```bash
docker exec anime_nginx nginx -t
docker exec anime_frontend find /usr/share/nginx/html -name "*.map"
# Không trả về file nào là đạt
```

**3. Kiểm tra nén Gzip và Micro-cache (gọi 2 lần liên tiếp):**
```bash
curl -s -D - -o /dev/null -H "Accept-Encoding: gzip" http://localhost:8081/api/animes | grep -iE "HTTP/|x-cache-status|content-encoding"
curl -s -D - -o /dev/null -H "Accept-Encoding: gzip" http://localhost:8081/api/animes | grep -iE "HTTP/|x-cache-status|content-encoding"
# Lần 1: MISS | Lần 2: HIT kèm content-encoding: gzip
```

**4. Kiểm tra Rate Limit chống spam `/api/login`:**
```bash
for i in $(seq 1 10); do
  curl -s -o /dev/null -w "Req $i: %{http_code}\n" -X POST http://localhost:8081/api/login -H "Content-Type: application/json" -d '{}'
done
# Các request đầu trả 400; từ khoảng request 6-7 trở đi Nginx trả 429
```

**5. Kiểm tra kết nối API ngoài từ container Backend:**
```bash
docker exec anime_backend wget -qO- --timeout=5 "[https://phimapi.com/v1/api/danh-sach/hoat-hinh?page=1](https://phimapi.com/v1/api/danh-sach/hoat-hinh?page=1)" | head -c 200
```

---

## Quy trình Git & Cập nhật code

Đảm bảo `.gitignore` luôn chứa:

```gitignore
.env
frontend/node_modules/
frontend/dist/
*.tar.gz
```

Đẩy thay đổi lên GitHub:

```bash
git status            # Đảm bảo không có file .env
git add .
git commit -m "Mô tả thay đổi"
git push
```

Nếu lỡ thêm `.env` vào Git trước đó, gỡ khỏi tracking mà không xóa file trên máy:

```bash
git rm --cached .env
```

---

## Xử lý lỗi thường gặp (Troubleshooting)

| Lỗi gặp phải | Nguyên nhân | Cách khắc phục |
| :--- | :--- | :--- |
| `missing go.sum entry` khi build `backend` | `RUN go mod tidy` chạy trước khi copy `main.go` | Trong `backend/Dockerfile`, đặt `COPY . .` trước `RUN go mod tidy` |
| `bind: address already in use` cổng `80` | Dịch vụ web hoặc container khác đang giữ cổng `80` | Kiểm tra bằng `sudo ss -tulpn \| grep :80`; trên local đổi sang `"8081:80"` trong `docker-compose.yml` |
| `403 Forbidden` khi mở `localhost` | Trình duyệt vào nhầm dịch vụ ở cổng `80` thay vì cổng `8081` | Truy cập đúng `http://localhost:8081` |
| `502 Bad Gateway` | Container `frontend`/`backend` dừng hoặc đổi IP nội bộ sau khi rebuild | Chạy `docker compose ps -a`, kiểm tra `docker compose logs backend frontend --tail 30`, sau đó `docker compose restart nginx` |
| `i/o timeout` khi bấm **Sync Dữ Liệu** | Nguồn API nước ngoài nghẽn hoặc DNS trong container bị chặn | Dùng nguồn `phimapi.com` (đã tích hợp); nếu vẫn timeout thêm `dns: [8.8.8.8, 1.1.1.1]` dưới service `backend` trong `docker-compose.yml` |
| API Admin trả `401` sau khi cập nhật `JWT_SECRET` | Token cũ trong `localStorage` ký bằng khóa cũ | Đăng xuất rồi đăng nhập lại để lấy token mới |
| Trang chủ chưa cập nhật ngay sau khi Admin thêm/xóa phim | Micro-cache Nginx lưu response `GET /api/` trong 15 giây | Đợi tối đa 15 giây rồi tải lại trang |

---

## Hướng phát triển tiếp theo

- Tách toàn bộ mật khẩu MySQL (`MYSQL_ROOT_PASSWORD`, `MYSQL_PASSWORD`, `DB_PASSWORD`) sang `.env` và cung cấp file `.env.example`.
- Bổ sung tính năng tự động chuyển tập tiếp theo (`onEnded` trong `VideoPlayer.jsx`), lịch sử xem, danh sách yêu thích và bình luận cho user đã đăng nhập JWT.
- Bổ sung API xóa tập phim (`DELETE /api/admin/episodes/:id`) và chỉnh sửa thông tin phim (`PUT /api/admin/animes/:id`).
- Thiết lập backup tự động database MySQL bằng `mysqldump` + `cron`.
- Bổ sung HTTPS (Certbot / Nginx Proxy Manager) và cấu hình `set_real_ip_from` nếu chạy qua Cloudflare.
- Khi tự lưu trữ video riêng: dùng `ffmpeg` cắt `.mp4` sang HLS (`.m3u8` + `.ts`) và lưu lên object storage như Cloudflare R2 để tiết kiệm băng thông VPS.
