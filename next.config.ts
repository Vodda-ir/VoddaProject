import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  /*
   * پیش‌نمایش سندباکس: پنل پیش‌نمایش فقط پورت ۳۰۰۰ را می‌بیند؛ همهٔ مسیرها به
   * فرانت‌اند اصلی وُدّا (پورت ۳۴۲۱ در frontend/) پراکسی می‌شوند تا لندینگ، اپ،
   * کاتالوگ و سیاست محتوا مستقیماً قابل بازبینی باشند. در محیط تولید این اسکفولد
   * اجرا نمی‌شود و بی‌اثر است.
   */
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/:path*",
          destination: "http://127.0.0.1:3421/:path*",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
