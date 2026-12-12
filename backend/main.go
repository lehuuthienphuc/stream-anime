package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
)

type User struct {
	ID           uint      `gorm:"primaryKey" json:"id"`
	Username     string    `gorm:"unique" json:"username"`
	Email        string    `gorm:"unique" json:"email"`
	PasswordHash string    `json:"-"`
	Role         string    `json:"role"`
	CreatedAt    time.Time `json:"created_at"`
}

type Genre struct {
	ID   uint   `gorm:"primaryKey" json:"id"`
	Name string `gorm:"unique" json:"name"`
	Slug string `gorm:"unique" json:"slug"`
}

type Anime struct {
	ID           uint      `gorm:"primaryKey" json:"id"`
	Title        string    `json:"title"`
	Slug         string    `gorm:"unique" json:"slug"`
	Description  string    `json:"description"`
	ThumbnailURL string    `json:"thumbnail_url"`
	ReleaseYear  int       `json:"release_year"`
	Status       string    `json:"status"`
	Episodes     []Episode `gorm:"foreignKey:AnimeID" json:"episodes,omitempty"`
	Genres       []Genre   `gorm:"many2many:anime_genres;" json:"genres,omitempty"`
}

type Episode struct {
	ID            uint   `gorm:"primaryKey" json:"id"`
	AnimeID       uint   `json:"anime_id"`
	EpisodeNumber int    `json:"episode_number"`
	Title         string `json:"title"`
	VideoURL      string `json:"video_url"`
}

var db *gorm.DB
var jwtSecret = []byte("anime_super_secret_jwt_key_2026")
var httpClient = &http.Client{Timeout: 15 * time.Second}

func toSlug(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	reg := regexp.MustCompile(`[^a-z0-9]+`)
	return strings.Trim(reg.ReplaceAllString(s, "-"), "-")
}

func initDB() {
	if secret := os.Getenv("JWT_SECRET"); secret != "" {
		jwtSecret = []byte(secret)
	}
	dsn := fmt.Sprintf("%s:%s@tcp(%s:%s)/%s?charset=utf8mb4&parseTime=True&loc=Local",
		os.Getenv("DB_USER"), os.Getenv("DB_PASSWORD"),
		os.Getenv("DB_HOST"), os.Getenv("DB_PORT"), os.Getenv("DB_NAME"),
	)

	var err error
	for i := 0; i < 15; i++ {
		db, err = gorm.Open(mysql.Open(dsn), &gorm.Config{})
		if err == nil {
			var count int64
			db.Model(&User{}).Where("email = ?", "admin@anime.local").Count(&count)
			hash, _ := bcrypt.GenerateFromPassword([]byte("admin123"), bcrypt.DefaultCost)
			if count == 0 {
				db.Create(&User{Username: "Admin", Email: "admin@anime.local", PasswordHash: string(hash), Role: "admin"})
			}
			log.Println("Kết nối MySQL thành công!")
			return
		}
		time.Sleep(3 * time.Second)
	}
	log.Fatal("Không thể kết nối MySQL:", err)
}

func generateToken(user User) (string, error) {
	claims := jwt.MapClaims{
		"user_id":  user.ID,
		"username": user.Username,
		"role":     user.Role,
		"exp":      time.Now().Add(72 * time.Hour).Unix(),
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString(jwtSecret)
}

func authMiddleware(requireAdmin bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if !strings.HasPrefix(authHeader, "Bearer ") {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Thiếu token xác thực"})
			return
		}
		tokenStr := strings.TrimPrefix(authHeader, "Bearer ")
		token, err := jwt.Parse(tokenStr, func(t *jwt.Token) (interface{}, error) { return jwtSecret, nil })
		if err != nil || !token.Valid {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Token không hợp lệ"})
			return
		}
		claims := token.Claims.(jwt.MapClaims)
		role, _ := claims["role"].(string)
		if requireAdmin && role != "admin" {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "Không có quyền Admin"})
			return
		}
		c.Next()
	}
}

// Sync dữ liệu từ nguồn KKPhim (phimapi.com) kèm thể loại tiếng Việt & link .m3u8 thật
func syncAnimeData(page int) (int, error) {
	listURL := fmt.Sprintf("https://phimapi.com/v1/api/danh-sach/hoat-hinh?page=%d&limit=10", page)
	resp, err := httpClient.Get(listURL)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()

	var listRes struct {
		Data struct {
			Items []struct {
				Slug string `json:"slug"`
			} `json:"items"`
		} `json:"data"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&listRes); err != nil {
		return 0, err
	}

	imported := 0
	for _, item := range listRes.Data.Items {
		if item.Slug == "" {
			continue
		}
		var existing Anime
		if err := db.Where("slug = ?", item.Slug).First(&existing).Error; err == nil {
			continue // Đã tồn tại thì bỏ qua
		}

		detailResp, err := httpClient.Get("https://phimapi.com/phim/" + item.Slug)
		if err != nil {
			continue
		}
		var detail struct {
			Movie struct {
				Name      string `json:"name"`
				Content   string `json:"content"`
				PosterURL string `json:"poster_url"`
				ThumbURL  string `json:"thumb_url"`
				Year      int    `json:"year"`
				Status    string `json:"status"`
				Category  []struct {
					Name string `json:"name"`
					Slug string `json:"slug"`
				} `json:"category"`
			} `json:"movie"`
			Episodes []struct {
				ServerData []struct {
					Name     string `json:"name"`
					LinkM3u8 string `json:"link_m3u8"`
				} `json:"server_data"`
			} `json:"episodes"`
		}
		if err := json.NewDecoder(detailResp.Body).Decode(&detail); err != nil {
			detailResp.Body.Close()
			continue
		}
		detailResp.Body.Close()

		var genreList []Genre
		for _, cat := range detail.Movie.Category {
			if cat.Slug == "" || cat.Name == "" {
				continue
			}
			var genre Genre
			db.Where(Genre{Slug: cat.Slug}).Attrs(Genre{Name: cat.Name}).FirstOrCreate(&genre)
			genreList = append(genreList, genre)
		}

		var epList []Episode
		if len(detail.Episodes) > 0 {
			for idx, ep := range detail.Episodes[0].ServerData {
				if ep.LinkM3u8 == "" {
					continue
				}
				epNum, err := strconv.Atoi(regexp.MustCompile(`\d+`).FindString(ep.Name))
				if err != nil || epNum == 0 {
					epNum = idx + 1
				}
				epList = append(epList, Episode{
					EpisodeNumber: epNum,
					Title:         "Tập " + ep.Name,
					VideoURL:      ep.LinkM3u8,
				})
			}
		}

		thumb := detail.Movie.PosterURL
		if thumb == "" {
			thumb = detail.Movie.ThumbURL
		}
		statusText := "Ongoing"
		if detail.Movie.Status == "completed" {
			statusText = "Completed"
		}

		anime := Anime{
			Title:        detail.Movie.Name,
			Slug:         item.Slug,
			Description:  detail.Movie.Content,
			ThumbnailURL: thumb,
			ReleaseYear:  detail.Movie.Year,
			Status:       statusText,
			Genres:       genreList,
			Episodes:     epList,
		}
		if db.Create(&anime).Error == nil {
			imported++
		}
	}
	return imported, nil
}

func main() {
	initDB()

	r := gin.Default()
	config := cors.DefaultConfig()
	config.AllowAllOrigins = true
	config.AllowHeaders = []string{"Origin", "Content-Length", "Content-Type", "Authorization"}
	r.Use(cors.New(config))

	api := r.Group("/api")
	{
		api.POST("/register", func(c *gin.Context) {
			var req struct {
				Username string `json:"username" binding:"required"`
				Email    string `json:"email" binding:"required"`
				Password string `json:"password" binding:"required"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": "Thiếu thông tin"})
				return
			}
			hash, _ := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
			user := User{Username: req.Username, Email: req.Email, PasswordHash: string(hash), Role: "user"}
			if err := db.Create(&user).Error; err != nil {
				c.JSON(http.StatusConflict, gin.H{"error": "Tài khoản đã tồn tại"})
				return
			}
			token, _ := generateToken(user)
			c.JSON(http.StatusCreated, gin.H{"token": token, "user": user})
		})

		api.POST("/login", func(c *gin.Context) {
			var req struct {
				Email    string `json:"email" binding:"required"`
				Password string `json:"password" binding:"required"`
			}
			if err := c.ShouldBindJSON(&req); err != nil {
				c.JSON(http.StatusBadRequest, gin.H{"error": "Thiếu thông tin"})
				return
			}
			var user User
			if err := db.Where("email = ?", req.Email).First(&user).Error; err != nil ||
				bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)) != nil {
				c.JSON(http.StatusUnauthorized, gin.H{"error": "Sai email hoặc mật khẩu"})
				return
			}
			token, _ := generateToken(user)
			c.JSON(http.StatusOK, gin.H{"token": token, "user": user})
		})

		api.GET("/genres", func(c *gin.Context) {
			var genres []Genre
			db.Order("name ASC").Find(&genres)
			c.JSON(http.StatusOK, genres)
		})

		api.GET("/animes", func(c *gin.Context) {
			var animes []Anime
			query := db.Preload("Episodes").Preload("Genres").Model(&Anime{})
			if search := c.Query("q"); search != "" {
				query = query.Where("animes.title LIKE ?", "%"+search+"%")
			}
			if genreSlug := c.Query("genre"); genreSlug != "" {
				query = query.Joins("JOIN anime_genres ON anime_genres.anime_id = animes.id").
					Joins("JOIN genres ON genres.id = anime_genres.genre_id").
					Where("genres.slug = ?", genreSlug)
			}
			query.Order("animes.id DESC").Find(&animes)
			c.JSON(http.StatusOK, animes)
		})

		api.GET("/animes/:id", func(c *gin.Context) {
			var anime Anime
			if err := db.Preload("Genres").Preload("Episodes", func(db *gorm.DB) *gorm.DB {
				return db.Order("episode_number ASC")
			}).First(&anime, c.Param("id")).Error; err != nil {
				c.JSON(http.StatusNotFound, gin.H{"error": "Không tìm thấy anime"})
				return
			}
			c.JSON(http.StatusOK, anime)
		})

		admin := api.Group("/admin", authMiddleware(true))
		{
			admin.GET("/stats", func(c *gin.Context) {
				var animeCount, episodeCount, userCount, genreCount int64
				db.Model(&Anime{}).Count(&animeCount)
				db.Model(&Episode{}).Count(&episodeCount)
				db.Model(&User{}).Count(&userCount)
				db.Model(&Genre{}).Count(&genreCount)
				c.JSON(http.StatusOK, gin.H{
					"total_animes":   animeCount,
					"total_episodes": episodeCount,
					"total_users":    userCount,
					"total_genres":   genreCount,
				})
			})

			admin.POST("/sync", func(c *gin.Context) {
				var req struct {
					Page int `json:"page"`
				}
				_ = c.ShouldBindJSON(&req)
				if req.Page <= 0 {
					req.Page = 1
				}
				count, err := syncAnimeData(req.Page)
				if err != nil {
					c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
					return
				}
				c.JSON(http.StatusOK, gin.H{"message": fmt.Sprintf("Đã đổ thành công %d bộ anime kèm tập phim thật!", count)})
			})

			admin.POST("/animes", func(c *gin.Context) {
				var input struct {
					Title        string `json:"title"`
					Description  string `json:"description"`
					ThumbnailURL string `json:"thumbnail_url"`
					ReleaseYear  int    `json:"release_year"`
					Status       string `json:"status"`
					GenreNames   string `json:"genre_names"`
				}
				if err := c.ShouldBindJSON(&input); err != nil {
					c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
					return
				}
				var genres []Genre
				if input.GenreNames != "" {
					for _, raw := range strings.Split(input.GenreNames, ",") {
						name := strings.TrimSpace(raw)
						if name != "" {
							var g Genre
							db.Where(Genre{Slug: toSlug(name)}).Attrs(Genre{Name: name}).FirstOrCreate(&g)
							genres = append(genres, g)
						}
					}
				}
				anime := Anime{
					Title:        input.Title,
					Slug:         toSlug(input.Title) + fmt.Sprintf("-%d", time.Now().Unix()%1000),
					Description:  input.Description,
					ThumbnailURL: input.ThumbnailURL,
					ReleaseYear:  input.ReleaseYear,
					Status:       input.Status,
					Genres:       genres,
				}
				db.Create(&anime)
				c.JSON(http.StatusCreated, anime)
			})

			admin.DELETE("/animes/:id", func(c *gin.Context) {
				db.Delete(&Anime{}, c.Param("id"))
				c.JSON(http.StatusOK, gin.H{"message": "Đã xóa"})
			})

			admin.POST("/episodes", func(c *gin.Context) {
				var input Episode
				if err := c.ShouldBindJSON(&input); err != nil {
					c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
					return
				}
				db.Create(&input)
				c.JSON(http.StatusCreated, input)
			})
		}
	}

	r.Run(":8080")
}
