'use strict';
// Small helpers shared by every other file: DOM lookup, maths, random numbers, direction vectors.

const $ = id => document.getElementById(id);
const V3 = THREE.Vector3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
function rng(seed) { let a = seed * 9973; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// Camera convention: yaw 0 looks toward -z. Forward = (-sin yaw, 0, -cos yaw).
const fwdOf = yaw => new V3(-Math.sin(yaw), 0, -Math.cos(yaw));
const rightOf = yaw => new V3(Math.cos(yaw), 0, -Math.sin(yaw));
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// prefers-reduced-motion: no white flash, and the camera shake is a quarter as strong (read live, so changing the setting applies at once)
const reduceMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const shakeK = () => reduceMotion() ? .25 : 1;
