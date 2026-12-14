package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gofiber/fiber/v2"
)

// RequireAdmin adalah gerbang seluruh konsol admin, termasuk memutuskan
// pengajuan misi spesial. Pengguna biasa (dan permintaan tanpa peran) harus
// berhenti di 403 sebelum handler mana pun berjalan.
func TestRequireAdmin(t *testing.T) {
	app := fiber.New()
	app.Use(func(c *fiber.Ctx) error {
		c.Locals("role", c.Get("X-Uji-Role"))
		return c.Next()
	})
	app.Post("/admin/pengajuan/:id", RequireAdmin(), func(c *fiber.Ctx) error {
		return c.SendStatus(http.StatusOK)
	})

	kasus := []struct {
		peran string
		mau   int
	}{
		{"admin", http.StatusOK},
		{"user", http.StatusForbidden},
		{"", http.StatusForbidden},
		{"Admin", http.StatusForbidden},
	}
	for _, k := range kasus {
		req := httptest.NewRequest(http.MethodPost, "/admin/pengajuan/abc", nil)
		req.Header.Set("X-Uji-Role", k.peran)
		resp, err := app.Test(req, -1)
		if err != nil {
			t.Fatalf("peran %q: %v", k.peran, err)
		}
		resp.Body.Close()
		if resp.StatusCode != k.mau {
			t.Errorf("peran %q = %d, mau %d", k.peran, resp.StatusCode, k.mau)
		}
	}
}
