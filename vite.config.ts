import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

// https://vite.dev/config/
export default defineConfig({
	build: {
   target: 'es2020', 
    cssTarget: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari13'],
    modulePreload: {
      polyfill: true
    }
  },
  optimizeDeps: {
    esbuildOptions: {
      target: 'es2020'
    }
  },
	plugins: [
		react(),
		tailwindcss(),
		VitePWA({
			devOptions: {
				enabled: true,
			},
			strategies: "injectManifest",
			srcDir: "src",
			filename: "service-worker.ts",
			registerType: "autoUpdate",
			includeAssets: [
				"favicon.ico",
				"apple-touch-icon.png",
				"offline-bg.jpg",
				"offline.html",
				"fonts/Satoshi/*.woff2",
			],
			manifest: {
				id: "/",
				name: "OrbitDesk",
				short_name: "OrbitDesk",
				description:
					"Your global workspace — world clocks, timezone-aware tasks with reminders, multi-currency finance and live FX in one offline-first PWA.",
				start_url: "/",
				scope: "/",
				display: "standalone",
				background_color: "#000000",
				theme_color: "#121212",
				categories: ["productivity", "finance", "utilities"],
				icons: [
					{
						src: "/icon-192x192.png",
						sizes: "192x192",
						type: "image/png",
						purpose: "any",
					},
					{
						src: "/icon-512x512.png",
						sizes: "512x512",
						type: "image/png",
						purpose: "any",
					},
					{
						src: "/maskable_icon_x192.png",
						sizes: "192x192",
						type: "image/png",
						purpose: "maskable",
					},
					{
						src: "/maskable_icon_x512.png",
						sizes: "512x512",
						type: "image/png",
						purpose: "maskable",
					},
				],
			},
		}),
	],
	// === Server tunneling ===
	// server: {
	// 	host: "0.0.0.0",
	// 	port: 5173,
	// 	hmr: {
	// 		clientPort: 443,
	// 	},
	// 	allowedHosts: [
	// 		".trycloudflare.com",
	// 	],
	// },
	// === End ===
	resolve: {
		alias: {
			"@": path.resolve(__dirname, "./src"),
		},
	},
});
