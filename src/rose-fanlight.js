import * as THREE from 'three';
import { bead, mesh, paintedTexture, wire } from './globe-workshop.js';

const petals = 7;
const sweep = Math.PI / petals;
const polar = (angle, r) => [r * Math.sin(angle), r * Math.cos(angle)];

// The same pointed lights describe both the pieces of glass and the raised
// leading. Each side is a quadratic curve in the local frame of its petal.
function outline(i, side) {
  const angle = i * sweep;
  return [polar(angle + side * sweep * 0.5, 0.58), polar(angle + side * sweep * 0.415, 1.98), polar(angle, 2.13)];
}

export function roseGlass(radius, spring) {
  return paintedTexture(768, 912, (c) => {
    c.translate(384, (912 * radius) / (radius + spring));
    c.scale(384 / radius, -912 / (radius + spring));
    c.lineJoin = 'round';
    c.strokeStyle = '#71503e';
    function glaze(tint, line = 0.024) {
      c.fillStyle = tint;
      c.fill();
      c.lineWidth = line;
      c.stroke();
    }
    function roundel(r, tint, x = 0, y = 0) {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      glaze(tint);
    }
    function rose(x, y, size) {
      c.save();
      c.translate(x, y);
      c.scale(size, size);
      for (let i = 0; i < 6; i++) {
        c.rotate(Math.PI / 3);
        c.beginPath();
        c.ellipse(0, 0.5, 0.375, 0.53, 0, 0, Math.PI * 2);
        glaze(i % 2 ? '#db7889da' : '#f19198d9', 0.085);
      }
      roundel(0.31, '#ffcb69');
      c.restore();
    }
    // Narrow coloured borders leave the garden visible through the sash.
    for (const x of [-2.53, 2.53]) {
      c.beginPath();
      c.rect(x - 0.072, -spring, 0.144, spring);
      glaze('#f4c06e85');
    }
    for (const x of [-2.01, -0.67, 0.67, 2.01]) {
      c.beginPath();
      c.moveTo(x - 0.665, -0.115);
      c.lineTo(x, -0.48);
      c.lineTo(x + 0.665, -0.115);
      c.lineTo(x + 0.665, 0);
      c.lineTo(x - 0.665, 0);
      c.closePath();
      glaze('#ffeeb386');
      c.beginPath();
      c.moveTo(x, -0.1);
      c.lineTo(x - 0.115, -0.3);
      c.lineTo(x, -0.5);
      c.lineTo(x + 0.115, -0.3);
      c.closePath();
      glaze('#cd6676cc');
    }
    c.beginPath();
    c.arc(0, 0, radius, 0, Math.PI);
    c.closePath();
    c.clip();
    roundel(2.72, '#fcd895ab');
    roundel(2.54, '#ffedd5ba');
    roundel(2.18, '#d28994bf');
    for (let i = -3; i <= 3; i++) {
      const [start, control, end] = outline(i, -1);
      const [finish, other] = outline(i, 1);
      c.beginPath();
      c.moveTo(...start);
      c.quadraticCurveTo(...control, ...end);
      c.quadraticCurveTo(...other, ...finish);
      c.closePath();
      glaze(i % 2 ? '#fff5ddd6' : '#ffe9d3e0');
      c.save();
      c.rotate(-sweep * i);
      for (const sign of [-1, 1]) {
        c.beginPath();
        c.moveTo(0, 1.39);
        c.quadraticCurveTo(0.01 * sign, 1.05, 0.22 * sign, 0.91);
        c.quadraticCurveTo(0.24 * sign, 1.23, 0, 1.39);
        glaze('#98b18dcc');
        c.beginPath();
        c.moveTo(0.15 * sign, 2.36);
        c.quadraticCurveTo(0.29 * sign, 2.57, 0.5 * sign, 2.3);
        c.quadraticCurveTo(0.36 * sign, 2.15, 0.15 * sign, 2.36);
        glaze('#9aa68bcc');
      }
      rose(0, 1.555, 0.244);
      roundel(0.114, '#dc8891', 0, 2.36);
      c.restore();
    }
    roundel(0.71, '#e6aa60');
    roundel(0.605, '#fff0c1');
    rose(0, 0, 0.53);
  });
}

export function tracery(parent, m, spring) {
  for (const r of [0.7, 2.18, 2.56]) {
    mesh(parent, new THREE.TorusGeometry(r, 0.038, 7, 64, Math.PI), m.gold, 0, spring, 0.117);
  }
  for (let i = -3; i <= 3; i++) {
    for (const sign of [-1, 1]) {
      const [start, control, end] = outline(i, sign).map(([x, y]) => new THREE.Vector3(x, y + spring, 0.12));
      const curve = new THREE.QuadraticBezierCurve3(start, control, end);
      wire(
        parent,
        m.gold,
        curve.getPoints(10).map((p) => p.toArray()),
        0.024,
      );
    }
    const [x, y] = polar(i * sweep, 2.145);
    bead(parent, m.cream, x, y + spring, 0.155, 0.066);
  }
}
