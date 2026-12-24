const n = Date.now, s = Number(process.env.CLOCK_SHIFT_MS || 0); Date.now = () => n() + s;
