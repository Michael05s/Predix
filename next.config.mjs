

const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "https", hostname: "polymarket.com" },
      { protocol: "https", hostname: "**" }, // allow any https image URL for profile pictures
    ],
  },
};

export default nextConfig;
