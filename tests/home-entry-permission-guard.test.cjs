const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const permissions = fs.readFileSync(path.join(ROOT, '權限表.html'), 'utf8');

function section(source, start, end) {
  const first = source.indexOf(start);
  assert.notEqual(first, -1, 'missing section start: ' + start);
  const last = source.indexOf(end, first);
  assert.notEqual(last, -1, 'missing section end: ' + end);
  return source.slice(first, last);
}

test('homepage entries use only explicit permission-matrix grants', () => {
  const matrixReader = section(index, 'function getPermFromMatrix(', 'function scheduleCloudSave(');
  const navGuard = section(index, 'function refreshButtonsForCurrentUser(){', 'function onIndexConfigApplied(');

  assert.match(matrixReader, /Object\.keys\(users\)\.find/);
  assert.match(matrixReader, /explicitPermissionValue\(pagePermissions\[btnId\]\)/);
  assert.match(navGuard, /shouldShow = isAuth && level === 'admin'/);
  assert.match(navGuard, /shouldShow = permissionIndex >= 0 && matrixPermission === true/);
  assert.doesNotMatch(navGuard, /getPermissionFromAuthRow|rolePermission/);
});

test('permission page blocks non-admin direct opens and auth bridges', () => {
  const guard = section(permissions, 'function denyAdminOnly(s){', 'function registerHeal(){');

  assert.match(guard, /if\(String\(s\.role\|\|s\.level\|\|""\)\.toLowerCase\(\)!=="admin"\) return denyAdminOnly\(s\)/);
  assert.match(guard, /此頁僅限 admin 帳號進入/);
  assert.match(guard, /b\.textContent="返回首頁"/);
  assert.doesNotMatch(guard, /clearAuth\(\)/);
  assert.match(permissions, /repair:function\(\)\{var s=readSession\(\);if\(s&&trusted\(s\)\)\{if\(String\(s\.role\|\|s\.level\|\|""\)\.toLowerCase\(\)==="admin"\)allow\(s\);else denyAdminOnly\(s\)\}/);
  assert.match(permissions, /BRIDGE_LOGIN__=function\(\)\{var s=readSession\(\);return !!\(s&&trusted\(s\)&&String\(s\.role\|\|s\.level\|\|""\)\.toLowerCase\(\)==="admin"&&allow\(s\)\)\}/);
});
