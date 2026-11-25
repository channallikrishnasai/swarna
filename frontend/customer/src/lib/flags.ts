/** The 3D layer is optional. It loads only when ?3d=1 is in the URL or VITE_ENABLE_3D=1 at build time. */
export function threeDEnabled(): boolean {
  if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("3d") === "0") return false;
  if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("3d") === "1") return true;
  return import.meta.env.VITE_ENABLE_3D === "1";
}
