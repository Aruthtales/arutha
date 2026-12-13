// Package handlers berisi handler HTTP untuk endpoint Arutha.
package handlers

import (
	"log"
	"net/http"

	"github.com/aruthtale/arutha/backend/internal/ai"
	"github.com/aruthtale/arutha/backend/internal/config"
	dbgen "github.com/aruthtale/arutha/backend/internal/db"
)

// Handler memegang dependensi bersama seluruh endpoint.
type Handler struct {
	Q          *dbgen.Queries
	Cfg        config.Config
	AI         *ai.Pool
	notifikasi *hubNotifikasi
	// httpGambar adalah klien untuk Supabase Storage; kosong berarti klien
	// bawaan berbatas waktu (lihat penyimpanan.go). Diisi test bila perlu.
	httpGambar *http.Client
}

// New membuat Handler baru.
func New(q *dbgen.Queries, cfg config.Config, pool *ai.Pool) *Handler {
	h := &Handler{Q: q, Cfg: cfg, AI: pool, notifikasi: newHubNotifikasi()}
	if h.pakaiSupabase() {
		log.Printf("unggahan: gambar disimpan di Supabase Storage (bucket %s)", cfg.SupabaseStorageBucket)
	} else {
		log.Printf("PERINGATAN unggahan: SUPABASE_SERVICE_ROLE_KEY belum terisi — gambar disimpan di folder lokal %s yang EPHEMERAL di container dan hilang saat redeploy/restart. Isi kunci itu di environment server untuk memakai Supabase Storage.", cfg.UploadDir)
	}
	return h
}
