// Draws the BIOBUZZ throwing game on a canvas, in the units of VIEW.

const allianceColors = {
    red: { main: "#e5322d", dark: "#a11a17", light: "#ff8a80" },
    blue: { main: "#2f6bff", dark: "#173fae", light: "#93b4ff" },
};

// The glow of clean throws, from the first in a row to the fifth.
const neonColors = ["#f4d5e5", "#f2a9cc", "#ff85c8", "#ff5cc2", "#ff2ebd"];

const pollenColors = { main: "#ffd42e", dark: "#c98f00", light: "#fff0a3" };

function line(ctx, points, close = false) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (close)
        ctx.closePath();
}

function drawBackground(ctx, camera) {
    // The neon lines and the team number lie under the canvas, in style.css.
    ctx.clearRect(-view.left, -view.top, view.width, view.height);

    // A honeycomb that moves slower than the field.
    const size = 34;
    const rowHeight = size * 1.5;
    const columnWidth = size * Math.sqrt(3);
    const shift = camera * 0.35;
    const first = Math.floor((shift - view.top) / rowHeight) - 1;
    const left = Math.floor(-view.left / columnWidth) - 1;
    for (let row = first; row < first + view.height / rowHeight + 3; row++) {
        for (let column = left; column < left + view.width / columnWidth + 3; column++) {
            const x = (column + (row & 1 ? 0.5 : 0)) * columnWidth;
            const y = row * rowHeight - shift;
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
                const angle = (Math.PI / 3) * i + Math.PI / 6;
                ctx.lineTo(x + Math.cos(angle) * (size - 3), y + Math.sin(angle) * (size - 3));
            }
            ctx.closePath();
            const filled = Math.abs(row * 7 + column * 13) % 11 === 0;
            ctx.fillStyle = "rgba(228, 132, 181, 0.07)";
            ctx.strokeStyle = "rgba(244, 213, 229, 0.055)";
            ctx.lineWidth = 1.5;
            if (filled)
                ctx.fill();
            ctx.stroke();
        }
    }
}

function drawBall(ctx, x, y, radius, colors, spin = 0) {
    ctx.save();
    ctx.translate(x, y);
    const fill = ctx.createRadialGradient(-radius * 0.35, -radius * 0.4, radius * 0.1, 0, 0, radius);
    fill.addColorStop(0, colors.light);
    fill.addColorStop(0.45, colors.main);
    fill.addColorStop(1, colors.dark);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // The holes of the plastic ball.
    ctx.rotate(spin);
    ctx.fillStyle = "rgba(21, 21, 25, 0.62)";
    for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i;
        ctx.beginPath();
        ctx.ellipse(Math.cos(angle) * radius * 0.66, Math.sin(angle) * radius * 0.66, radius * 0.13, radius * 0.2, angle, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawCellBack(ctx, target, alliance) {
    const { half, bottom, depth } = target;
    const colors = allianceColors[alliance];

    // The far side of the opening is peaked, like the real CELL.
    line(ctx, [[-half, 0], [-half * 0.8, -9], [0, -20], [half * 0.8, -9], [half, 0], [bottom, depth], [-bottom, depth]], true);
    ctx.fillStyle = "rgba(220, 230, 255, 0.13)";
    ctx.fill();
    line(ctx, [[-half, 0], [-half * 0.8, -9], [0, -20], [half * 0.8, -9], [half, 0]]);
    ctx.strokeStyle = colors.dark;
    ctx.lineWidth = 4;
    ctx.stroke();
}

function drawCellFront(ctx, target, alliance) {
    const { half, bottom, depth } = target;
    const colors = allianceColors[alliance];

    line(ctx, [[-half, 0], [half, 0], [bottom, depth], [-bottom, depth]], true);
    ctx.fillStyle = "rgba(220, 230, 255, 0.16)";
    ctx.fill();

    // The bar across the clear panels.
    const middle = (half + bottom) / 2;
    line(ctx, [[-middle, depth / 2], [middle, depth / 2]]);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    line(ctx, [[-half, 0], [-bottom, depth], [bottom, depth], [half, 0]]);
    ctx.strokeStyle = colors.main;
    ctx.lineWidth = 6;
    ctx.stroke();
    line(ctx, [[-half, 0], [half, 0]]);
    ctx.strokeStyle = colors.light;
    ctx.lineWidth = 4;
    ctx.stroke();

    // The four AprilTags under the CELL.
    for (let i = 0; i < 4; i++) {
        const x = -24 + i * 12.6;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x, depth + 3, 10, 10);
        ctx.fillStyle = "#101010";
        ctx.fillRect(x + 1.5, depth + 4.5, 7, 7);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x + 3 + (i % 2) * 2, depth + 6, 2, 2);
        ctx.fillRect(x + 5 - (i % 2) * 2, depth + 8, 2, 2);
    }
}

// The soft shadow in the air under a CELL.
function drawFloatShadow(ctx, target) {
    ctx.save();
    ctx.translate(target.x - Math.sin(target.angle) * target.depth, target.y + target.depth + 36);
    ctx.scale(1, 0.2);
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 36);
    shade.addColorStop(0, "rgba(0, 0, 0, 0.5)");
    shade.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(0, 0, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawFlowerBack(ctx, target) {
    const { half, depth } = target;
    const side = target.x > VIEW.width / 2 ? 1 : -1;

    // The bracket to the wall and the backstop above the opening.
    ctx.fillStyle = "#5d677c";
    ctx.fillRect(side > 0 ? half : -half - 16, depth - 30, 16, 10);
    line(ctx, [[side * half, 0], [side * half, -15], [0, -21]]);
    ctx.strokeStyle = "#7b3f98";
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.fillStyle = "rgba(190, 150, 230, 0.2)";
    ctx.fillRect(-half, 0, half * 2, depth);
    ctx.fillStyle = "#2f7d32";
    ctx.fillRect(-4, 0, 8, depth);
}

function drawFlowerFront(ctx, target) {
    const { half, depth } = target;
    for (const x of [-half, half]) {
        ctx.fillStyle = "#43a047";
        ctx.fillRect(x - 5, 0, 10, depth);
        ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
        ctx.fillRect(x - 3, 0, 2.5, depth);
    }
    ctx.fillStyle = "#23293a";
    ctx.fillRect(-half - 7, depth * 0.62, half * 2 + 14, 8);
    ctx.fillRect(-half - 9, depth - 4, half * 2 + 18, 10);
    ctx.fillStyle = "#f0a53a";
    ctx.fillRect(-half - 8, -4, half * 2 + 16, 11);
    ctx.fillStyle = "#ffd08a";
    ctx.fillRect(-half - 8, -4, half * 2 + 16, 3);
}

function inTarget(ctx, target, draw) {
    ctx.save();
    ctx.translate(target.x, target.y);
    ctx.rotate(target.angle);
    // A tipping HIVE swings over and comes back.
    if (target.tipping > 0) {
        const swing = Math.sin(target.tipping * 14) * target.tipping * 0.6;
        ctx.translate(0, target.depth);
        ctx.rotate(swing);
        ctx.translate(0, -target.depth);
    }
    draw();
    ctx.restore();
}

function drawTrail(ctx, trail, radius, color) {
    ctx.fillStyle = color;
    trail.forEach((point, i) => {
        const part = (i + 1) / trail.length;
        ctx.globalAlpha = part * 0.35;
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius * part * 0.9, 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.globalAlpha = 1;
}

// Wide faint strokes under a thin bright one look like a neon tube. Canvas
// shadows would too, but they are slow on phones.
function drawNeonTrail(ctx, trail, radius, color) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const [width, alpha, stroke] of [
        [2.2, 0.1, color],
        [1.3, 0.25, color],
        [0.7, 0.6, color],
        [0.25, 0.9, "#ffffff"],
    ]) {
        ctx.strokeStyle = stroke;
        for (let i = 1; i < trail.length; i++) {
            const part = i / trail.length;
            ctx.globalAlpha = alpha * part;
            ctx.lineWidth = radius * width * part;
            line(ctx, [
                [trail[i - 1].x, trail[i - 1].y],
                [trail[i].x, trail[i].y],
            ]);
            ctx.stroke();
        }
    }
    ctx.restore();
}

function drawGlow(ctx, x, y, size, color) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.55;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, size);
    glow.addColorStop(0, color);
    // The same colour without opacity.
    glow.addColorStop(1, color + "00");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawGame(ctx, game, scene, alliance) {
    const { ball, current, next, camera } = game;
    const colors = ball.nectar ? allianceColors[alliance] : pollenColors;
    const radius = ballRadius(game);

    drawBackground(ctx, camera);
    ctx.save();
    ctx.translate(0, -camera);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const targets = [current, next];
    for (const target of targets) {
        if (target.kind === "cell")
            drawFloatShadow(ctx, target);
        inTarget(ctx, target, () => target.kind === "cell"
            ? drawCellBack(ctx, target, alliance)
            : drawFlowerBack(ctx, target));
    }

    // The glow lasts until a throw touches an edge.
    const neon = game.combo > 0 && !game.touched ? neonColors[game.combo - 1] : null;
    if (neon) {
        drawNeonTrail(ctx, scene.trail, radius, neon);
        drawGlow(ctx, ball.x, ball.y, radius * 2.1, neon);
    }
    else {
        drawTrail(ctx, scene.trail, radius, colors.main);
    }

    previewPath(game).forEach((point, i, path) => {
        ctx.globalAlpha = 0.9 * (1 - i / path.length);
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(point.x, point.y, 4 - i * 0.18, 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.globalAlpha = 1;

    // The pulled ball moves back a little, away from the throw.
    const pull = game.aim ? game.aim.power * 7 : 0;
    const angle = game.aim?.angle ?? 0;
    drawBall(ctx, ball.x - Math.sin(angle) * pull, ball.y + Math.cos(angle) * pull, radius, colors, game.state === "held" ? current.angle : game.flight * 6);

    for (const target of targets) {
        inTarget(ctx, target, () => target.kind === "cell"
            ? drawCellFront(ctx, target, alliance)
            : drawFlowerFront(ctx, target));
    }

    for (const { x, y, age, combo } of scene.bursts) {
        const part = age / BURST_TIME;
        ctx.globalAlpha = 1 - part;
        ctx.strokeStyle = neonColors[combo - 1];
        ctx.lineWidth = 5 * (1 - part) + 1;
        ctx.beginPath();
        ctx.arc(x, y, 18 + part * 48, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = "center";
    for (const popup of scene.popups) {
        ctx.globalAlpha = Math.max(0, 1 - popup.age / 1.3);
        ctx.font = `italic 900 ${popup.big ? 30 : 21}px ${getComputedStyle(ctx.canvas).fontFamily}`;
        ctx.fillStyle = popup.big ? "#ff85c8" : "#ffffff";
        const x = Math.max(90, Math.min(VIEW.width - 90, popup.x));
        ctx.fillText(popup.text, x, popup.y - 40 - popup.age * 45);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // The field walls, which the ball bounces off.
    ctx.fillStyle = "rgba(228, 132, 181, 0.55)";
    ctx.fillRect(0, -view.top, 3, view.height);
    ctx.fillRect(VIEW.width - 3, -view.top, 3, view.height);
}
