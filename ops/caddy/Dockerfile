# Build a Caddy binary that includes the Cloudflare DNS-01 module so
# operators who pick the DNS-01 challenge can issue/renew certs without
# exposing port 80 publicly.
FROM caddy:2-builder AS builder
RUN xcaddy build \
    --with github.com/caddy-dns/cloudflare

FROM caddy:2
COPY --from=builder /usr/bin/caddy /usr/bin/caddy
