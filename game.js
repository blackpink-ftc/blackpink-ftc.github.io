// The rules and physics of the BIOBUZZ throwing game, without any drawing.
// Lengths are in game units (the view is 400 × 640), time is in seconds, y
// grows downwards. An angle of 0 points up and grows clockwise.

const VIEW = { width: 400, height: 640 };
const POLLEN_RADIUS = 13;
const NECTAR_RADIUS = 16;
const TIPS_AFTER = 4;
const STEP = 1 / 120;

// Values from Table 10-2 of the BIOBUZZ Competition Manual.
const POINTS = { cell: 2, tip: 20, flower: 5 };

// Our own bonus for each bounce off a wall on the way in.
const RICOCHET = 3;
const MAX_RICOCHETS = 3;

// The periods of a match in seconds, and how the season manual rewards tips.
const MATCH = { auto: 30, pause: 8, teleop: 120, finalMinute: 60 };
const MATCH_LENGTH = MATCH.auto + MATCH.pause + MATCH.teleop;
const MATCH_NECTAR = 5;
const RP_TIPS = [4, 7];

const GRAVITY = 900;
const MAX_SPEED = 900;
const MIN_POWER = 0.15;
const MAX_ANGLE = 1.4;
const MAX_COMBO = 5;
const RIM = 4;

function cell(x, y, angle, sway = 0) {
    return {
        kind: "cell",
        x,
        y,
        angle,
        half: 44,
        bottom: 37,
        depth: 48,
        sway,
        phase: 0,
        baseX: x,
        tipping: 0,
    };
}

function flower(x, y) {
    return {
        kind: "flower",
        x,
        y,
        angle: 0,
        half: 30,
        bottom: 30,
        depth: 104,
        sway: 0,
        phase: 0,
        baseX: x,
        tipping: 0,
    };
}

// The mode is "endless", where a miss ends the game, or "match", where the
// clock does.
function createGame(mode = "endless", random = Math.random) {
    const current = cell(110, 0, 0);
    const game = {
        mode,
        ball: { x: 0, y: 0, vx: 0, vy: 0, nectar: false },
        state: "held",
        // The ball rolls down to its place instead of jumping there.
        settle: { x: 0, y: 0 },
        current,
        next: cell(285, -130, -0.35),
        aim: null,
        released: false,
        touched: false,
        bounces: 0,
        flight: 0,
        score: 0,
        catches: 0,
        combo: 0,
        fill: 0,
        tips: 0,
        // Only in a match: the clock starts with the first throw.
        running: false,
        elapsed: 0,
        autoTips: 0,
        flowers: 0,
        nectar: MATCH_NECTAR,
        camera: cameraFor(current),
        random,
    };
    holdBall(game);
    return game;
}

// Which period of the match it is and how many seconds of it are left.
function matchPeriod({ elapsed }) {
    const teleop = MATCH.auto + MATCH.pause;
    if (elapsed < MATCH.auto)
        return { name: "auto", left: MATCH.auto - elapsed };
    if (elapsed < teleop)
        return { name: "pause", left: teleop - elapsed };
    return { name: "teleop", left: Math.max(0, MATCH_LENGTH - elapsed) };
}

// FLOWERS open when a minute is left.
function isFinalMinute(game) {
    return game.elapsed >= MATCH_LENGTH - MATCH.finalMinute;
}

function canThrow(game) {
    return (
        game.state === "held" &&
        (game.mode !== "match" || matchPeriod(game).name !== "pause")
    );
}

function ballRadius(game) {
    return game.ball.nectar ? NECTAR_RADIUS : POLLEN_RADIUS;
}

function cameraFor(target) {
    return target.y - VIEW.height * 0.7;
}

function toLocal(target, x, y) {
    const dx = x - target.x;
    const dy = y - target.y;
    const cos = Math.cos(target.angle);
    const sin = Math.sin(target.angle);
    return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos };
}

function toWorld(target, x, y) {
    const cos = Math.cos(target.angle);
    const sin = Math.sin(target.angle);
    return {
        x: target.x + x * cos - y * sin,
        y: target.y + x * sin + y * cos,
    };
}

// Where the held ball is, seen from its place at the bottom of the target.
function settleFrom(game, x, y) {
    const { current } = game;
    const local = toLocal(current, x, y);
    game.settle = { x: local.x, y: local.y - restDepth(game) };
}

function restDepth(game) {
    const { current } = game;
    return current.kind === "cell" ? current.depth - ballRadius(game) - 3 : 8;
}

function holdBall(game) {
    const { current, ball, settle } = game;
    const place = toWorld(current, settle.x, restDepth(game) + settle.y);
    Object.assign(ball, place, { vx: 0, vy: 0 });
}

// Later targets are further away, tilt more, and some of them move.
function nextTarget(game, toFlower) {
    const { current, catches, random } = game;
    const toRight = current.baseX < VIEW.width / 2;
    const level = Math.min(catches / 35, 1);

    // A FLOWER stands at the wall.
    if (toFlower) {
        return flower(toRight ? VIEW.width - 42 : 42, current.y - 110 - random() * 60);
    }

    const inset = 78 + random() * 52;
    const tilt = random() * (0.2 + level * 0.25);
    const sways = catches >= 15 && random() < 0.15 + level * 0.25;
    return cell(toRight ? VIEW.width - inset : inset, current.y - 115 - random() * (55 + level * 50), toRight ? -tilt : tilt, sways ? 15 + random() * 15 : 0);
}

// Aims the held ball. Power is between 0 and 1.
function setAim(game, aim) {
    if (!canThrow(game))
        return;
    game.aim = aim && {
        angle: Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, aim.angle)),
        power: Math.max(0, Math.min(1, aim.power)),
    };
}

function canLaunch(aim) {
    return aim !== null && aim.power >= MIN_POWER;
}

function launchVelocity({ angle, power }) {
    const speed = MAX_SPEED * (0.35 + 0.65 * power);
    return { vx: Math.sin(angle) * speed, vy: -Math.cos(angle) * speed };
}

// Throws the ball; a pull that is too short puts it back.
function launch(game) {
    const { aim } = game;
    if (!canThrow(game))
        return [];
    game.aim = null;
    if (!canLaunch(aim))
        return [];

    // The CELL turns towards the throw gradually; finish the turn first.
    if (game.current.kind === "cell")
        game.current.angle = aim.angle;
    game.settle = { x: 0, y: 0 };
    holdBall(game);
    Object.assign(game.ball, launchVelocity(aim));
    game.running = true;
    game.state = "flying";
    game.released = false;
    game.touched = false;
    game.bounces = 0;
    game.flight = 0;
    return [{ type: "launch" }];
}

// The first part of the path, for the dotted line.
function previewPath(game, dots = 9) {
    if (!canLaunch(game.aim))
        return [];
    const radius = ballRadius(game);
    let { x, y } = game.ball;
    let { vx, vy } = launchVelocity(game.aim);
    const path = [];

    for (let step = 1; path.length < dots; step++) {
        vy += GRAVITY * STEP;
        x += vx * STEP;
        y += vy * STEP;
        if (x < radius || x > VIEW.width - radius) {
            x = Math.max(radius, Math.min(VIEW.width - radius, x));
            vx = -vx * 0.8;
        }
        if (step % 6 === 0)
            path.push({ x, y });
    }
    return path;
}

// Pushes the ball out of a wall of the target and reflects its speed.
function collide(game, target) {
    const { ball } = game;
    const reach = ballRadius(game) + RIM;
    const { half, bottom, depth } = target;
    const corners = [
        toWorld(target, -half, 0),
        toWorld(target, -bottom, depth),
        toWorld(target, bottom, depth),
        toWorld(target, half, 0),
    ];
    let hit = false;

    for (let i = 0; i < 3; i++) {
        const a = corners[i];
        const b = corners[i + 1];
        const abx = b.x - a.x;
        const aby = b.y - a.y;
        const along = Math.max(0, Math.min(1, ((ball.x - a.x) * abx + (ball.y - a.y) * aby) / (abx * abx + aby * aby)));
        const dx = ball.x - (a.x + abx * along);
        const dy = ball.y - (a.y + aby * along);
        const distance = Math.hypot(dx, dy);
        if (distance >= reach || distance === 0)
            continue;

        const nx = dx / distance;
        const ny = dy / distance;
        ball.x += nx * (reach - distance);
        ball.y += ny * (reach - distance);
        const speed = ball.vx * nx + ball.vy * ny;
        if (speed < 0) {
            ball.vx -= 1.5 * speed * nx;
            ball.vy -= 1.5 * speed * ny;
            hit ||= speed < -40;
        }
        game.touched = true;
    }
    return hit;
}

function capture(game, target) {
    game.state = "held";

    // Falling back into the same target is safe but earns nothing.
    if (target === game.current) {
        settleFrom(game, game.ball.x, game.ball.y);
        game.combo = 0;
        return [];
    }

    const { x, y } = game.ball;
    game.combo = game.touched ? 0 : Math.min(MAX_COMBO, game.combo + 1);
    const ricochets = Math.min(MAX_RICOCHETS, game.bounces);
    let points = POINTS[target.kind] + game.combo + ricochets * RICOCHET;
    let tip = false;

    if (target.kind === "cell") {
        game.fill += 1;
        if (game.fill === TIPS_AFTER) {
            tip = true;
            game.fill = 0;
            game.tips += 1;
            // A tip that ends before TELEOP counts for AUTO.
            if (game.mode === "match" && matchPeriod(game).name !== "teleop")
                game.autoTips += 1;
            target.tipping = 0.9;
            points += POINTS.tip;
        }
    }

    target.sway = 0;
    target.baseX = target.x;
    game.score += points;
    game.catches += 1;
    game.current = target;
    if (target.kind === "flower") {
        game.flowers += 1;
        game.nectar -= 1;
    }
    // A FLOWER comes after a tip, and in the final minute of a match after
    // every CELL while there is NECTAR left for it.
    const toFlower =
        game.mode === "match"
            ? target.kind === "cell" && isFinalMinute(game) && game.nectar > 0
            : tip;
    // Only NECTAR goes into a FLOWER. A CELL takes both, so chance decides.
    game.ball.nectar = toFlower || game.random() < 0.5;
    game.next = nextTarget(game, toFlower);
    settleFrom(game, x, y);

    return [
        {
            type: "score",
            x,
            y,
            points,
            kind: target.kind,
            combo: game.combo,
            ricochets,
            tip,
        },
    ];
}

// Moves the clock of a match and reports the moments that matter.
function stepClock(game) {
    if (!game.running || game.elapsed >= MATCH_LENGTH)
        return [];
    const before = matchPeriod(game).name;
    const wasFinal = isFinalMinute(game);
    game.elapsed += STEP;
    const { name } = matchPeriod(game);
    if (name !== before) {
        if (name === "pause")
            game.aim = null;
        return [{ type: "period", name }];
    }
    return !wasFinal && isFinalMinute(game) ? [{ type: "final" }] : [];
}

// Moves the game on by one STEP.
function stepGame(game) {
    if (game.mode !== "match")
        return stepBall(game);
    if (game.state === "over")
        return [];

    const events = [...stepClock(game), ...stepBall(game)];
    // A ball thrown before the buzzer may still land.
    if (game.elapsed >= MATCH_LENGTH && game.state === "held") {
        game.state = "over";
        game.aim = null;
        events.push({ type: "over" });
    }
    return events;
}

function stepBall(game) {
    const { ball, current, next } = game;

    if (next.sway > 0) {
        next.phase += STEP * 1.6;
        next.x = next.baseX + Math.sin(next.phase) * next.sway;
    }
    current.tipping = Math.max(0, current.tipping - STEP);
    game.camera += (cameraFor(current) - game.camera) * 5 * STEP;

    if (game.state === "held") {
        if (current.kind === "cell") {
            const angle = game.aim?.angle ?? 0;
            current.angle += (angle - current.angle) * 14 * STEP;
        }
        game.settle.x -= game.settle.x * 9 * STEP;
        game.settle.y -= game.settle.y * 9 * STEP;
        holdBall(game);
        return [];
    }
    if (game.state === "over")
        return [];

    const events = [];
    const radius = ballRadius(game);
    const targets = game.released ? [next, current] : [next];
    const before = targets.map((target) => toLocal(target, ball.x, ball.y).y);

    ball.vy += GRAVITY * STEP;
    ball.x += ball.vx * STEP;
    ball.y += ball.vy * STEP;
    game.flight += STEP;

    if (ball.x < radius || ball.x > VIEW.width - radius) {
        ball.x = Math.max(radius, Math.min(VIEW.width - radius, ball.x));
        ball.vx *= -0.8;
        game.bounces += 1;
        events.push({ type: "wall" });
    }

    for (const [index, target] of targets.entries()) {
        if (collide(game, target))
            events.push({ type: "hit" });
        const local = toLocal(target, ball.x, ball.y);
        if (before[index] < 0 && local.y >= 0 && Math.abs(local.x) < target.half) {
            return [...events, ...capture(game, target)];
        }
    }

    // The old target becomes solid once the ball is clear of its opening.
    if (!game.released) {
        const local = toLocal(current, ball.x, ball.y);
        game.released =
            local.y < -(radius + RIM) ||
                Math.hypot(local.x, local.y) > current.half + radius + 12;
    }

    if (ball.y > cameraFor(current) + VIEW.height + 40) {
        if (game.mode === "match") {
            // The clock keeps running, so a miss only costs time.
            game.state = "held";
            game.combo = 0;
            events.push({ type: "miss" });
        }
        else {
            game.state = "over";
            events.push({ type: "over" });
        }
    }
    else if (game.flight > 8) {
        // A ball that came to rest on a rim goes back for another throw.
        game.state = "held";
        game.combo = 0;
    }
    return events;
}
