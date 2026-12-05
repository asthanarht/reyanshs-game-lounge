export const meta = {
  game: "Magnet Racer",
  minPlayers: 1,
  maxPlayers: 1,
  track: {
    length: 1200,
    width: 18,
    gap: [870, 900],
    rolls: [[0, 0], [180, 0], [300, 1.5707963267948966], [410, 1.5707963267948966], [530, 3.141592653589793], [650, 3.141592653589793], [790, 0], [1200, 0]],
    pads: [[120, -3], [430, 3], [790, -3], [1040, 3]],
    barriers: [[340, 4], [730, -4], [1080, -4]],
  },
};

export function setup(players) {
  return {
    player: players[0],
    tick: 0,
    distance: 0,
    speed: 0,
    lateral: 0,
    lateralSpeed: 0,
    height: 0,
    verticalSpeed: 0,
    airTime: 0,
    attached: true,
    magnet: true,
    battery: 100,
    checkpoint: 0,
    crashes: 0,
    penalty: 0,
    lastMask: 0,
    lastPad: -1,
    event: "",
    eventTick: -120,
    topSpeed: 0,
    finished: false,
  };
}

export function validateAction(state, playerId, action) {
  if (!state || state.player !== playerId) return { ok: false, error: "Only the seated driver can race." };
  if (state.finished) return { ok: false, error: "Race finished. Restart to drive again." };
  if (!action || action.type !== "drive") return { ok: false, error: "Expected a drive action." };
  if (!Number.isInteger(action.startTick) || action.startTick !== state.tick) {
    return { ok: false, error: "Race input is out of sequence. Reload to recover the saved race." };
  }
  if (!Array.isArray(action.frames) || action.frames.length < 1 || action.frames.length > 60) {
    return { ok: false, error: "Drive batches must contain 1-60 frames." };
  }
  if (action.frames.some((mask) => !Number.isInteger(mask) || mask < 0 || mask > 63)) {
    return { ok: false, error: "Invalid driving controls." };
  }
  return { ok: true };
}

function crash(s) {
  s.distance = s.checkpoint * 200 + 2;
  s.speed = 12;
  s.lateral = 0;
  s.lateralSpeed = 0;
  s.height = 0;
  s.verticalSpeed = 0;
  s.airTime = 0;
  s.attached = true;
  s.magnet = true;
  s.crashes += 1;
  s.penalty += 2;
  s.event = "respawn";
  s.eventTick = s.tick;
}

function step(s, mask) {
  const dt = 1 / 60;
  s.tick += 1;
  const throttle = Boolean(mask & 1);
  const brake = Boolean(mask & 2);
  const steer = Number(Boolean(mask & 8)) - Number(Boolean(mask & 4));
  const boosting = Boolean(mask & 16) && s.battery > 0 && !brake;
  const jump = Boolean(mask & 32) && !(s.lastMask & 32);
  s.lastMask = mask;

  if (jump) {
    if (s.attached) {
      s.attached = false;
      s.magnet = false;
      s.verticalSpeed = 11;
      s.height = 0.15;
      s.airTime = 0;
      s.event = "jump";
    } else {
      s.magnet = !s.magnet;
      s.event = s.magnet ? "reconnect" : "release";
    }
    s.eventTick = s.tick;
  }

  const acceleration = (brake ? -42 : throttle ? 30 : -8) - s.speed * 0.55 + (boosting ? 32 : 0);
  s.speed = Math.max(0, Math.min(boosting ? 84 : 70, s.speed + acceleration * dt));
  s.battery = Math.max(0, Math.min(100, s.battery + (boosting ? -34 : 15) * dt));
  s.lateralSpeed += (steer * (3 + s.speed * 0.12) - s.lateralSpeed) * 8 * dt;
  // Faster magnetic travel creates an outward load; braking restores precision.
  if (s.attached && s.speed > 61 && s.distance > 180 && s.distance < 790) {
    s.lateralSpeed += (s.speed - 61) * 0.16 * dt;
  }
  s.lateral += s.lateralSpeed * dt;
  const previousDistance = s.distance;
  s.distance += s.speed * dt;
  const inGap = s.distance >= meta.track.gap[0] && s.distance <= meta.track.gap[1];

  if (!s.attached) {
    s.airTime += dt;
    s.verticalSpeed -= 18 * dt;
    s.height += s.verticalSpeed * dt;
    if (s.airTime > 0.85) s.magnet = true;
    if (s.magnet && !inGap && s.verticalSpeed < 0 && s.height <= 0.65) {
      s.attached = true;
      s.height = 0;
      s.verticalSpeed = 0;
      s.event = "land";
      s.eventTick = s.tick;
    }
  }

  if ((s.attached && inGap) || s.height < -1 || Math.abs(s.lateral) > 8.4) {
    crash(s);
    return;
  }
  for (const [at, lane] of meta.track.barriers) {
    if (previousDistance < at + 2 && s.distance >= at - 2 && Math.abs(s.lateral - lane) < 2.5 && s.height < 1.4) {
      crash(s);
      return;
    }
  }
  for (let i = 0; i < meta.track.pads.length; i++) {
    const [at, lane] = meta.track.pads[i];
    if (s.lastPad !== i && Math.abs(s.distance - at) < 7 && Math.abs(s.lateral - lane) < 2.3 && s.attached) {
      s.lastPad = i;
      s.speed = Math.min(84, s.speed + 12);
      s.battery = Math.min(100, s.battery + 18);
      s.event = "pad";
      s.eventTick = s.tick;
    }
  }
  s.checkpoint = Math.max(s.checkpoint, Math.min(5, Math.floor(s.distance / 200)));
  s.topSpeed = Math.max(s.topSpeed, s.speed);
  if (s.distance >= meta.track.length) {
    s.distance = meta.track.length;
    s.finished = true;
    s.event = "finish";
    s.eventTick = s.tick;
  }
}

export function applyAction(state, playerId, action) {
  const next = { ...state };
  for (const mask of action.frames) {
    if (next.finished) break;
    step(next, mask);
  }
  return next;
}

export function isGameOver(state) {
  if (!state.finished) return { over: false };
  return { over: true, winner: state.player, time: state.tick / 60 + state.penalty, crashes: state.crashes };
}

export function viewFor(state, playerId) {
  return { ...state, canDrive: playerId === state.player };
}
