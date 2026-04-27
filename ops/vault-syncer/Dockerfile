FROM alpine:3.20

RUN apk add --no-cache git curl bash tini

COPY sync.sh /sync.sh
RUN chmod +x /sync.sh

# Run the sync loop in foreground; sleep between iterations.
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["/sync.sh"]
