const pages = process.env.NEXT_PUBLIC_PAGES === "1";
export default {
  ...(pages ? { basePath: "/barber-mirror", distDir: "pages-export" } : {}),
  trailingSlash: true,
  skipTrailingSlashRedirect: true,
  devIndicators: false,
  ...(process.env.NODE_ENV === "production"
    ? { output: "export" }
    : {
        async rewrites() {
          return [
            {
              source: "/v1/:path*",
              destination: "http://127.0.0.1:8000/v1/:path*",
            },
          ];
        },
      }),
};
