// Utilitaires DOM partagés (table d'entraînement et lecteur de replays). Inclus dans les pages par build.sh :
// pas de module ES, ce sont des const de portée globale d'un <script> classique.
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// localStorage sans exception (navigation privée, stockage refusé)
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
