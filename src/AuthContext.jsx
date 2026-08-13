import { createContext } from "react";

// JWT internal (§13 lti-auth-middleware) -- identitas user Moodle yang login,
// dipakai memanggil service lain (mis. RIASEC) supaya data tersimpan atas nama
// user yang benar, bukan anonim. Diisi App.jsx setelah exchange/refresh sukses.
// name/email juga dititipkan di sini (bukan di JWT) supaya halaman seperti
// PersonalityPage bisa pre-fill form tanpa user mengetik ulang.
export const AuthContext = createContext({
  jwt: null,
  name: null,
  email: null,
  isAdmin: false,
  refreshJwt: async () => null,
});
