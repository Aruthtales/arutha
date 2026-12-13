# ---------- tahap build ----------
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api

# ---------- tahap jalan ----------
FROM alpine:3.20 AS run
RUN apk add --no-cache ca-certificates && adduser -D -u 10001 arutha
COPY --from=build /out/api /usr/local/bin/api
# Folder kerja + folder unggahan lokal dimiliki pengguna non-root. Tanpa ini
# UPLOAD_DIR=./uploads jatuh ke /uploads di root filesystem yang tidak bisa
# ditulis arutha, dan setiap unggahan gagal "folder unggahan tidak siap".
# Folder ini hanya cadangan ephemeral — penyimpanan utama Supabase Storage.
WORKDIR /app
RUN mkdir -p /app/uploads && chown -R arutha:arutha /app
USER arutha
EXPOSE 8080
ENTRYPOINT ["api"]
