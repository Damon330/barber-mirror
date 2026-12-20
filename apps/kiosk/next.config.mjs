const target = process.env.NEXT_PUBLIC_PAGES;
const pages = target === "1" || target === "vercel";
export default {
  ...(pages
    ? {
        basePath: target === "1" ? "/barber-mirror" : "",
        distDir: "pages-export",
      }
    : {}),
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
