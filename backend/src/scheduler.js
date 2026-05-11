import cron from 'node-cron';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const STATE_DIR = join(__dirname, '..', 'data');
const STATE_PATH = join(STATE_DIR, 'cron-schedule.json');

const TZ = process.env.TIMEZONE || 'Asia/Shanghai';

let task = null;
let currentSchedule = null;
let currentEnabled = true;
let savedRunFn = null;

function loadState() {
  if (existsSync(STATE_PATH)) {
    try {
      const j = JSON.parse(readFileSync(STATE_PATH, 'utf8'));
      return {
        schedule: j.schedule || process.env.CRON_SCHEDULE || '30 9 * * *',
        enabled: j.enabled !== false, // 默认开启
      };
    } catch {}
  }
  return { schedule: process.env.CRON_SCHEDULE || '30 9 * * *', enabled: true };
}

function persistState() {
  if (!existsSync(STATE_DIR)) mkdirSync(STATE_DIR, { recursive: true });
  writeFileSync(STATE_PATH, JSON.stringify({
    schedule: currentSchedule,
    enabled: currentEnabled,
    updated_at: new Date().toISOString(),
  }));
}

export function getSchedule() {
  return currentSchedule || loadState().schedule;
}

export function isEnabled() {
  return currentEnabled;
}

export function setSchedule(newSchedule, runFn) {
  if (!cron.validate(newSchedule)) throw new Error(`Invalid cron expression: ${newSchedule}`);
  if (task) { task.stop(); task = null; }
  currentSchedule = newSchedule;
  if (runFn) savedRunFn = runFn;
  if (currentEnabled && savedRunFn) {
    task = cron.schedule(newSchedule, savedRunFn, { timezone: TZ });
  }
  persistState();
  return newSchedule;
}

export function setEnabled(enabled) {
  currentEnabled = !!enabled;
  if (task) { task.stop(); task = null; }
  if (currentEnabled && savedRunFn) {
    task = cron.schedule(currentSchedule, savedRunFn, { timezone: TZ });
  }
  persistState();
  return currentEnabled;
}

export function initSchedule(runFn) {
  const st = loadState();
  currentSchedule = st.schedule;
  currentEnabled = st.enabled;
  savedRunFn = runFn;
  if (currentEnabled) {
    task = cron.schedule(currentSchedule, runFn, { timezone: TZ });
  }
  persistState();
  return { schedule: currentSchedule, enabled: currentEnabled };
}

export function timeToCron(timeStr) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!m) throw new Error(`Invalid time format: "${timeStr}" (expected HH:MM)`);
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (h < 0 || h > 23 || min < 0 || min > 59) throw new Error(`Out of range: ${timeStr}`);
  return `${min} ${h} * * *`;
}

export function cronToTime(cronStr) {
  const parts = cronStr.trim().split(/\s+/);
  if (parts.length !== 5) return null;
  const [m, h, dom, mon, dow] = parts;
  if (dom !== '*' || mon !== '*' || dow !== '*') return null;
  if (!/^\d+$/.test(m) || !/^\d+$/.test(h)) return null;
  return `${String(parseInt(h, 10)).padStart(2, '0')}:${String(parseInt(m, 10)).padStart(2, '0')}`;
}

export function getTimezone() { return TZ; }
