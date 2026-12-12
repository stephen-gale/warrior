# Builds were done by `npm run shot`; this serves dist/, plays a few seconds headlessly at a phone's size
# (393 x 744, Steve's Android with Chrome's address bar) and saves screenshots into shots/.
import http.server, socketserver, threading, os, sys
from functools import partial
from playwright.sync_api import sync_playwright

os.makedirs('shots', exist_ok=True)
handler = partial(http.server.SimpleHTTPRequestHandler, directory='dist')
handler.log_message = lambda *a: None
srv = socketserver.TCPServer(('127.0.0.1', 0), handler)
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
chrome = os.environ.get('CHROME', '/usr/bin/google-chrome')

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = b.new_context(viewport={'width': 393, 'height': 744}, device_scale_factor=2, has_touch=True)
    pg = ctx.new_page()
    sounds = []
    pg.on('response', lambda r: sounds.append(r.status) if '/sounds/' in r.url else None)
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(f'http://127.0.0.1:{port}/#autotest')
    pg.wait_for_selector('#go', timeout=60000)
    pg.wait_for_timeout(450); pg.screenshot(path='shots/title-new.png')
    # A character with some progress: level 9, a few greens, talent points to spend, run level 2 open.
    pg.evaluate('''localStorage.setItem('warrior-character', JSON.stringify({ level: 9, xp: 300, talents: { cruelty: 3, toughness: 2 }, nextItem: 20, runLevel: 1, bestRun: 1, upgrade: true,
      worn: { weapon: { id: 1, slot: 'weapon', name: 'Bonesplitter', rarity: 'blue', level: 7, stats: { str: 3, sta: 2 } }, head: { id: 2, slot: 'head', name: 'Padded Cap of Stamina', level: 3, stats: { sta: 3 } } },
      bag: [{ id: 3, slot: 'head', name: 'Chain Coif of the Tiger', level: 8, stats: { str: 3, agi: 3 } }, { id: 4, slot: 'feet', name: 'Padded Boots of the Monkey', level: 6, stats: { agi: 2, sta: 3 } },
      { id: 5, slot: 'weapon', name: 'Chipped Sword of Strength', level: 2, stats: { str: 3 } }, { id: 6, slot: 'chest', name: 'Padded Vest of the Whale', level: 4, stats: { sta: 2, spi: 1 } },
      { id: 7, slot: 'head', name: 'Padded Cap of the Wolf', level: 1, stats: { agi: 1, spi: 1 } }, { id: 8, slot: 'weapon', name: "Soldier's Longsword of the Tiger", level: 11, stats: { str: 6, agi: 5 } },
      { id: 9, slot: 'hands', name: 'Banded Gauntlets of the Bear', level: 22, stats: { str: 7, sta: 7 } }, { id: 10, slot: 'weapon', name: 'Gloomreaver', level: 6, stats: { str: 7, agi: 5 }, rarity: 'blue' }] }))''')
    pg.reload(); pg.wait_for_selector('#go', timeout=60000)
    pg.wait_for_timeout(450); pg.screenshot(path='shots/title.png')
    pg.click('#charbtn'); pg.wait_for_timeout(450); pg.screenshot(path='shots/character.png')
    pg.evaluate('document.getElementById("overlay").scrollTop = 400'); pg.wait_for_timeout(100); pg.screenshot(path='shots/character2.png')
    pg.click('[data-item="3"]'); pg.wait_for_timeout(300); pg.screenshot(path='shots/item.png'); pg.mouse.click(10, 10)
    pg.click('[data-item="8"]'); pg.wait_for_timeout(300); pg.screenshot(path='shots/item-hands.png'); pg.mouse.click(10, 10)
    pg.evaluate('document.getElementById("overlay").scrollTop = 0'); pg.click('[data-worn="main"]'); pg.wait_for_timeout(300); pg.screenshot(path='shots/item-worn.png'); pg.mouse.click(10, 700)
    # Spin the paper doll with a swipe.
    box = pg.locator('#doll3d').bounding_box(); pg.mouse.move(box['x'] + 20, box['y'] + 90); pg.mouse.down(); pg.mouse.move(box['x'] + 110, box['y'] + 90, steps=6); pg.mouse.up(); pg.wait_for_timeout(500); pg.screenshot(path='shots/doll-spun.png')
    pg.click('#back')
    pg.click('#charbtn'); pg.wait_for_timeout(700); pg.click('#talbtn'); pg.wait_for_timeout(700); pg.click('[data-tal="cruelty"]', force=True); pg.wait_for_timeout(450); pg.screenshot(path='shots/talents.png')
    pg.click('#back'); pg.wait_for_timeout(300); pg.click('#back'); pg.wait_for_timeout(300)  # (talents → character → home)
    pg.click('#rlup'); pg.wait_for_timeout(450); pg.screenshot(path='shots/runlevel.png'); pg.click('#rldown')
    pg.click('#statsbtn'); pg.wait_for_timeout(450); pg.screenshot(path='shots/settings.png')
    pg.click('#sstats'); pg.wait_for_timeout(450); pg.screenshot(path='shots/stats.png'); pg.click('#tacct'); pg.wait_for_timeout(300); pg.screenshot(path='shots/stats-account.png'); pg.click('#back')
    pg.click('#scredits'); pg.wait_for_timeout(450); pg.screenshot(path='shots/credits.png'); pg.click('#back'); pg.click('#back')
    pg.click('#go'); pg.wait_for_timeout(60); pg.screenshot(path='shots/loading.png')
    pg.wait_for_timeout(2500); pg.screenshot(path='shots/start.png')
    # The quest givers: a giver's card, then the quest log once it's taken.
    g0 = pg.evaluate("__zone().town.givers[0]")
    pg.evaluate(f"__tp({g0['x']}, {g0['z'] + 4})"); pg.wait_for_timeout(1500); pg.screenshot(path='shots/givers.png')
    gp = pg.evaluate(f"(() => {{ const p = new __THREE.Vector3({g0['x']}, 0.9, {g0['z']}).project(__view.camera); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; }})()")
    pg.mouse.click(gp[0], gp[1]); pg.wait_for_timeout(450); pg.screenshot(path='shots/quest-card.png')
    pg.click('#questcard .ok'); pg.wait_for_timeout(600); pg.screenshot(path='shots/quest-log.png')
    pg.wait_for_timeout(2500)
    pg.screenshot(path='shots/room.png')
    # Walk up and fight: Attack starts auto attack (level 9: Heroic Strike, Charge, Cleave and Rend known).
    pg.keyboard.down('KeyW'); pg.wait_for_timeout(900); pg.keyboard.up('KeyW')
    pg.keyboard.press('KeyJ'); pg.wait_for_timeout(700); pg.screenshot(path='shots/auto.png')
    pg.evaluate('__tp(8, 60)'); pg.wait_for_timeout(2500); pg.screenshot(path='shots/camp.png')
    # In a fight at level 16 (every ability): auto attack on, Heroic Strike queued, then the pop-ups.
    pg.evaluate("__set(s => { s.level = 18; s.player.rage = 70; const e = s.enemies.find(e => e.state !== 'dead'); if (!e) return; e.pos = { x: s.player.pos.x + 1.2, z: s.player.pos.z }; e.cd = 99; e.hp = e.maxHp; })")
    pg.keyboard.press('KeyJ'); pg.wait_for_timeout(100); pg.keyboard.press('Digit1'); pg.wait_for_timeout(80); pg.screenshot(path='shots/abilities.png')
    pg.keyboard.press('Digit4'); pg.wait_for_timeout(150); pg.screenshot(path='shots/gcd.png')
    pg.evaluate("__set(s => { s.player.overpowerT = 1; s.player.gcd = 0; const e = s.enemies.find(e => e.id === s.player.target); if (e) e.hp = Math.round(e.maxHp * 0.15); })"); pg.wait_for_timeout(400); pg.screenshot(path='shots/overpower.png')
    pg.keyboard.press('Digit6'); pg.wait_for_timeout(250); pg.screenshot(path='shots/overpower-hit.png')
    pg.wait_for_timeout(1300)
    pg.evaluate("__set(s => { s.player.gcd = 0; s.player.rage = 70; const e = s.enemies.find(e => e.id === s.player.target); if (e) { e.hp = Math.round(e.maxHp * 0.15); e.sunderT = 15; e.bleed = 2; } })"); pg.wait_for_timeout(300); pg.screenshot(path='shots/execute-ready.png')
    pg.keyboard.press('Digit7'); pg.wait_for_timeout(250); pg.screenshot(path='shots/execute.png')
    # Thunder Clap among them.
    pg.evaluate("__set(s => { s.player.rage = 70; s.player.gcd = 0; s.player.clapCd = 0; })")
    pg.keyboard.press('Digit5'); pg.wait_for_timeout(260); pg.screenshot(path='shots/clap-windup.png')
    pg.wait_for_timeout(120); pg.screenshot(path='shots/clap.png')
    pg.wait_for_timeout(500); pg.screenshot(path='shots/clap-after.png')
    box = pg.locator('#b-charge').bounding_box(); cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    pg.mouse.move(cx, cy); pg.mouse.down(); pg.mouse.move(cx - 30, cy - 30, steps=5); pg.wait_for_timeout(200); pg.screenshot(path='shots/wheel.png'); pg.mouse.up()
    # Installable: a manifest with icons, and a service worker in control.
    installable = pg.evaluate('''async () => { const r = await navigator.serviceWorker.getRegistration(); const m = await (await fetch('manifest.webmanifest')).json(); return !!r && m.icons.length >= 2; }''')
    print('installable:', installable)
    # A level-up: the ding (no menu; the fight carries on).
    pg.evaluate("__set(s => { s.level = 9; s.xp = 1609; s.enemies = []; s.camps.forEach(c => { c.status = 'cleared'; c.timer = 999; }); s.givers[0].status = 'taken'; s.givers[0].have = 3; })")
    pg.evaluate("__set(s => { s.fx = { ...s.fx, expertise: 1 }; s.enemies = [{ id: 900, type: 'goblin', camp: 0, home: { ...s.player.pos }, pos: { x: s.player.pos.x, z: s.player.pos.z - 1.2 }, knock: { x: 0, z: 0 }, facing: 0, hp: 1, maxHp: 28, state: 'chase', t: 0, cd: 99, token: false, orbit: 1, slow: 0, bleed: 0, bleedT: 0, bleedDmg: 0, sunderT: 0, level: 9 }]; })")
    pg.keyboard.press('KeyJ'); pg.wait_for_timeout(1200); pg.screenshot(path='shots/ding.png'); pg.wait_for_timeout(500); pg.screenshot(path='shots/ding2.png')
    pg.wait_for_selector('#learned .ok', timeout=5000); pg.wait_for_timeout(350); pg.screenshot(path='shots/learned.png'); pg.click('#learned .ok'); pg.wait_for_timeout(300)
    # A green on the ground: its beam.
    pg.evaluate("__set(s => { s.loot.push({ id: 950, pos: { x: s.player.pos.x + 2.5, z: s.player.pos.z - 2 }, item: { id: 950, slot: 'hands', name: 'Padded Gloves of the Boar', level: 4, stats: { str: 2, spi: 2 } } }); })")
    pg.evaluate("__set(() => {})")
    pg.wait_for_timeout(800)
    pg.screenshot(path='shots/loot.png')
    # A green flying in: the arc and its trail in the sky, then landing.
    pg.evaluate('__drop()'); pg.wait_for_timeout(450); pg.screenshot(path='shots/drop-fly.png')
    pg.wait_for_timeout(450); pg.screenshot(path='shots/drop-fly2.png')
    pg.wait_for_timeout(900); pg.screenshot(path='shots/drop-land.png')
    # A shrine, then walking into it.
    pg.evaluate("__set(s => { s.shrines.forEach(x => { x.used = false; }); })")
    pos = pg.evaluate("(() => { const z = window.__zone(); return z.shrines[0]; })()")
    pg.evaluate(f"__tp({pos['x']}, {pos['z'] + 5})"); pg.wait_for_timeout(1200); pg.screenshot(path='shots/shrine.png')
    pg.evaluate(f"__tp({pos['x']}, {pos['z'] + 1})"); pg.wait_for_timeout(700); pg.screenshot(path='shots/shrine-used.png')
    # The cave: its mouth at the forest's edge, then walking in (the first room, a camp room, a tunnel).
    cv = pg.evaluate("(() => { const c = window.__zone().cave; return { e: c.entrance, d: c.mouths[0].dir, s: c.start, rooms: c.rooms, open: [...c.open].slice(0, 3) }; })()")
    pg.evaluate(f"__tp({cv['e']['x'] - cv['d']['x'] * 7}, {cv['e']['z'] - cv['d']['z'] * 7})"); pg.wait_for_timeout(1500); pg.screenshot(path='shots/cave-mouth.png')
    key = {(1, 0): 'KeyD', (-1, 0): 'KeyA', (0, 1): 'KeyS', (0, -1): 'KeyW'}[(round(cv['d']['x']), round(cv['d']['z']))]
    pg.evaluate(f"__tp({cv['e']['x'] - cv['d']['x'] * 2}, {cv['e']['z'] - cv['d']['z'] * 2})"); pg.keyboard.down(key); pg.wait_for_timeout(1500); pg.keyboard.up(key); pg.wait_for_timeout(1200); pg.screenshot(path='shots/cave-in.png')
    r1 = cv['rooms'][1]
    pg.evaluate(f"__tp({(r1['x'] + r1['w'] / 2) * 4}, {(r1['z'] + r1['h']) * 4 + 3})"); pg.wait_for_timeout(1800); pg.screenshot(path='shots/cave-room.png')
    # The graveyard and its mausoleum, then inside the crypt.
    cr = pg.evaluate("(() => { const c = window.__zone().dungeons[1]; return { e: c.entrance, d: c.mouths[0].dir, rooms: c.rooms, start: c.start }; })()")
    pg.evaluate(f"__tp({cr['e']['x'] - cr['d']['x'] * 9}, {cr['e']['z'] - cr['d']['z'] * 9 + 2})"); pg.wait_for_timeout(1800); pg.screenshot(path='shots/graveyard.png')
    q = cr['rooms'][1]
    pg.evaluate(f"__tp({(q['x'] + q['w'] / 2) * 4}, {(q['z'] + q['h']) * 4 + 3})"); pg.wait_for_timeout(1800); pg.screenshot(path='shots/crypt.png')
    # A crypt camp: the skeletons lying among the bones, then getting up as you walk in.
    cc = pg.evaluate("(() => { const z = window.__zone(); const b = z.dungeons[1].box; return z.camps.filter(k => k.cave && k.x >= b.cx0 * 4 && k.x < (b.cx1 + 1) * 4 && k.z >= b.cz0 * 4 && k.z < (b.cz1 + 1) * 4)[0]; })()")
    pg.evaluate("__set(s => { s.enemies = []; for (const c of s.camps) c.status = 'dormant'; })")
    pg.evaluate(f"__tp({cc['x']}, {cc['z'] + 12})"); pg.wait_for_timeout(1500); pg.screenshot(path='shots/crypt-lying.png')
    pg.evaluate(f"__tp({cc['x']}, {cc['z'] + 8})"); pg.wait_for_timeout(1100); pg.screenshot(path='shots/crypt-awaken.png')
    # The swamp: its way in, and a room inside.
    sw = pg.evaluate("(() => { const c = window.__zone().dungeons[2]; return { e: c.entrance, d: c.mouths[0].dir, rooms: c.rooms }; })()")
    pg.evaluate(f"__tp({sw['e']['x'] - sw['d']['x'] * 7}, {sw['e']['z'] - sw['d']['z'] * 7})"); pg.wait_for_timeout(1800); pg.screenshot(path='shots/swamp-way.png')
    q = sw['rooms'][1]
    pg.evaluate(f"__tp({(q['x'] + q['w'] / 2) * 4}, {(q['z'] + q['h'] / 2) * 4})"); pg.wait_for_timeout(1800); pg.screenshot(path='shots/swamp.png')
    # The desert: its way in, and a room inside.
    ds = pg.evaluate("(() => { const c = window.__zone().dungeons[3]; return { e: c.entrance, d: c.mouths[0].dir, rooms: c.rooms }; })()")
    pg.evaluate(f"__tp({ds['e']['x'] - ds['d']['x'] * 7}, {ds['e']['z'] - ds['d']['z'] * 7})"); pg.wait_for_timeout(1800); pg.screenshot(path='shots/desert-way.png')
    q = ds['rooms'][1]
    pg.evaluate(f"__tp({(q['x'] + q['w'] / 2) * 4}, {(q['z'] + q['h'] / 2) * 4})"); pg.wait_for_timeout(1800); pg.screenshot(path='shots/desert.png')
    # The snowfields: its way in, and a room inside.
    sn = pg.evaluate("(() => { const c = window.__zone().dungeons[4]; return { e: c.entrance, d: c.mouths[0].dir, rooms: c.rooms }; })()")
    pg.evaluate(f"__tp({sn['e']['x'] - sn['d']['x'] * 7}, {sn['e']['z'] - sn['d']['z'] * 7})"); pg.wait_for_timeout(1800); pg.screenshot(path='shots/snow-way.png')
    q = sn['rooms'][1]
    pg.evaluate(f"__tp({(q['x'] + q['w'] / 2) * 4}, {(q['z'] + q['h'] / 2) * 4})"); pg.wait_for_timeout(1800); pg.screenshot(path='shots/snow.png')
    # The bosses, one to each kind of ground, in a line.
    for i, group in enumerate([['chieftain', 'sporeking', 'lich'], ['bogtyrant', 'sandreaver', 'rimefiend']]):
        pg.evaluate("""([g, i]) => __set(s => { s.enemies = g.map((type, k) => ({ id: 700 + 10 * i + k, type, level: 1, camp: 0, home: { ...s.player.pos }, pos: { x: s.player.pos.x + (k - 1) * 3.4, z: s.player.pos.z - 4.5 }, knock: { x: 0, z: 0 }, facing: 0, hp: 100, maxHp: 100, state: 'stunned', t: 99, cd: 99, token: false, orbit: 1, slow: 0, bleed: 0, bleedT: 0, bleedDmg: 0, sunderT: 0 })); })""", [group, i])
        pg.wait_for_timeout(1500); pg.screenshot(path=f'shots/bosses-{i + 1}.png')
    # The forest's newer mobs in a line: a woodland bandit, an ogre, a rock elemental (and a hobgoblin for size).
    pg.evaluate("__set(s => { s.enemies = ['woodbandit', 'ogre', 'bat'].map((type, k) => ({ id: 760 + k, type, level: 1, camp: 0, home: { ...s.player.pos }, pos: { x: s.player.pos.x + (k - 1) * 3.2, z: s.player.pos.z - 5 }, knock: { x: 0, z: 0 }, facing: 0, hp: 100, maxHp: 100, state: 'stunned', t: 99, cd: 99, token: false, orbit: 1, slow: 0, bleed: 0, bleedT: 0, bleedDmg: 0, sunderT: 0 })); })")
    pg.wait_for_timeout(1500); pg.screenshot(path='shots/forest-mobs.png')
    pg.evaluate("__set(s => { s.enemies = []; })")
    # Each landmark, from the south.
    for st in pg.evaluate("__zone().sites"):
        pg.evaluate("__set(s => { s.enemies = []; s.camps.forEach(c => { c.status = 'cleared'; c.timer = 999; }); })")
        pg.evaluate(f"__tp({st['x']}, {st['z'] + 16})"); pg.wait_for_timeout(1800); pg.screenshot(path=f"shots/site-{st['kind']}.png")
    pg.evaluate("__set(s => { s.enemies = []; })")
    pg.evaluate("__tp(0, 60)"); pg.wait_for_timeout(600)
    # Woodland mobs: wolves and a hobgoblin.
    pg.evaluate("""__set(s => { const p = s.player.pos, mk = (id, type, dx, dz, hp, level) => ({ id, type, level, camp: 0, home: { x: p.x + dx, z: p.z + dz }, pos: { x: p.x + dx, z: p.z + dz }, knock: { x: 0, z: 0 }, facing: 0, hp, maxHp: hp, state: 'idle', t: 0, cd: 99, token: false, orbit: 1, slow: 0 });
      s.enemies = [mk(701, 'wolf', -2, -4, 66, 4), mk(702, 'wolf', 0, -4.5, 66, 9), mk(703, 'hobgoblin', 2.4, -4, 360, 13)]; })""")
    pg.wait_for_timeout(1500); pg.screenshot(path='shots/woodland.png')
    pg.evaluate("__set(s => { s.enemies = []; })")
    # The Chieftain and his two guards.
    pg.evaluate("""__set(s => { const p = s.player.pos, mk = (id, type, dx, hp, level) => ({ id, type, level, camp: 0, home: { x: p.x + dx, z: p.z - 6 }, pos: { x: p.x + dx, z: p.z - 6 }, knock: { x: 0, z: 0 }, facing: 0, hp, maxHp: hp, state: 'idle', t: 0, cd: 99, token: false, orbit: 1, slow: 0 });
      s.enemies = [mk(801, 'chieftain', 0, 1300, 19), mk(802, 'guard', -2.6, 480, 13), mk(803, 'guard', 2.6, 480, 13)]; s.boss = 801; })""")
    pg.wait_for_timeout(1000); pg.screenshot(path='shots/boss.png')
    # Defeating him finishes his quest: the banner; handed in at its giver, the reward.
    pg.evaluate("__set(s => { s.givers[0] = { quest: 'bossForest', have: 0, status: 'taken' }; s.enemies = s.enemies.filter(e => e.id === 801); const b = s.enemies[0]; b.hp = 1; b.state = 'chase'; b.pos = { x: s.player.pos.x, z: s.player.pos.z - 1.6 }; })")
    pg.keyboard.press('KeyJ'); pg.wait_for_timeout(900); pg.screenshot(path='shots/quest-done.png'); pg.wait_for_timeout(2600); pg.screenshot(path='shots/quest-next.png')
    # A boss quest: he waits in his lair (the forest's in the ruins), rising as you come near.
    lair = pg.evaluate("__zone().lairs.forest")
    pg.evaluate("__set(s => { s.enemies = []; s.boss = null; s.givers[0] = { quest: 'bossForest', have: 0, status: 'taken' }; })")
    pg.evaluate(f"__tp({lair['x']}, {lair['z'] + 11})"); pg.wait_for_timeout(2500); pg.screenshot(path='shots/lair.png')
    pg.evaluate("__set(s => { s.enemies = []; s.boss = null; s.givers[0] = { quest: 'ears', have: 0, status: 'taken' }; })")
    pg.click('#pause'); pg.wait_for_timeout(200); pg.screenshot(path='shots/paused.png')
    pg.click('#charbtn'); pg.wait_for_timeout(450); pg.screenshot(path='shots/pause-character.png')
    pg.click('#talbtn'); pg.wait_for_timeout(150); pg.click('[data-tal="toughness"]'); pg.click('#learn'); pg.wait_for_timeout(450); pg.screenshot(path='shots/pause-talents.png')
    print('max health after Toughness mid-run:', pg.evaluate('__game().player.maxHp'))
    pg.click('#back'); pg.wait_for_timeout(200); pg.click('#back'); pg.wait_for_timeout(100)  # (talents → character → paused)
    pg.click('#resume'); pg.wait_for_timeout(300)
    if not installable: errors.append('not installable')
    print('sounds loaded:', sum(1 for s in sounds if s == 200), 'of', len(sounds))
    # Plate: a set from several classes, a two-handed weapon and an off-hand blade, on the paper doll and in a run in each
    # fighting style (the style button cycles them).
    ctx = b.new_context(viewport={'width': 393, 'height': 744}, device_scale_factor=3, has_touch=True)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(f'http://127.0.0.1:{port}/#autotest'); pg.wait_for_selector('#go', timeout=60000)
    pg.evaluate('''(() => { const it = (id, kind, level, extra = {}) => ({ id, kind, name: kind, level, suffixes: ['of the Bear'], stats: { str: 4, sta: 3 }, ...extra });
      localStorage.setItem('warrior-character', JSON.stringify({ level: 18, xp: 0, talents: {}, nextItem: 40, runLevel: 3, bag: [],
        worn: { head: it(1, 'head', 18, { armour: 20 }), shoulders: it(2, 'shoulders', 27, { armour: 30 }), chest: it(3, 'chest', 13, { armour: 30 }), hands: it(4, 'hands', 22, { armour: 20 }),
          legs: it(5, 'legs', 8, { armour: 15 }), feet: it(6, 'feet', 3, { armour: 4 }), main: it(7, 'one', 18, { weapon: 'axe', damage: 25, rarity: 'blue' }), shield: it(8, 'shield', 18, { armour: 30 }),
          two: it(9, 'two', 18, { weapon: 'sword', damage: 25 }), off: it(10, 'one', 18, { weapon: 'mace', damage: 25 }) } })); })()''')
    pg.reload(); pg.wait_for_selector('#go', timeout=60000); pg.wait_for_timeout(300)
    pg.click('#charbtn'); pg.wait_for_timeout(900); pg.screenshot(path='shots/gear-character.png')
    pg.locator('#doll3d').screenshot(path='shots/gear-doll.png')
    pg.click('#back'); pg.wait_for_timeout(200)
    pg.click('#go'); pg.wait_for_function('!document.body.classList.contains("menu")', timeout=60000); pg.wait_for_timeout(1500)
    for name in ['shield', 'two', 'dual']:
        if name != 'shield': pg.keyboard.press('KeyO'); pg.wait_for_timeout(1400)
        print('style:', pg.evaluate('__game().style'))
        pg.screenshot(path=f'shots/gear-run-{name}.png', clip={'x': 96, 'y': 290, 'width': 200, 'height': 260})
        if name == 'two':  # running with it: both hands still on it
            pg.keyboard.down('KeyD'); pg.wait_for_timeout(500); pg.screenshot(path='shots/gear-run-two-moving.png', clip={'x': 96, 'y': 290, 'width': 200, 'height': 260}); pg.keyboard.up('KeyD')
    pg.keyboard.press('KeyJ'); pg.wait_for_timeout(260); pg.screenshot(path='shots/gear-dual-swing.png', clip={'x': 96, 'y': 230, 'width': 200, 'height': 260})
    pg.wait_for_timeout(300); pg.screenshot(path='shots/gear-hud.png')
    # Styles are picked on the Character screen: Equip under the shield, mid-run.
    pg.click('#pause'); pg.wait_for_timeout(200); pg.click('#charbtn'); pg.wait_for_timeout(600)
    pg.click('[data-style="shield"]'); pg.wait_for_timeout(500); pg.screenshot(path='shots/gear-equip.png')
    print('style after Equip:', pg.evaluate('__game().style'))
    # A brand-new character: a poor sword and shield, unarmoured (no helm, cloth shirt and trousers, sandals).
    pg.close(); ctx = b.new_context(viewport={'width': 393, 'height': 744}, device_scale_factor=2, has_touch=True); pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(f'http://127.0.0.1:{port}/#autotest'); pg.wait_for_selector('#go', timeout=60000); pg.wait_for_timeout(300)
    pg.click('#charbtn'); pg.wait_for_timeout(900); pg.screenshot(path='shots/fresh-character.png'); pg.click('#back'); pg.wait_for_timeout(200)
    # Rend on a mob: its debuff over the health bar.
    pg.click('#go'); pg.wait_for_function('!document.body.classList.contains("menu")', timeout=60000); pg.wait_for_timeout(1500)
    pg.evaluate("__set(s => { s.enemies = [{ id: 990, type: 'goblin', level: 1, camp: 0, home: { ...s.player.pos }, pos: { x: s.player.pos.x + 1.5, z: s.player.pos.z - 4 }, knock: { x: 0, z: 0 }, facing: 0, hp: 400, maxHp: 560, state: 'stunned', t: 99, cd: 99, token: false, orbit: 1, slow: 0, bleed: 3, bleedT: 2, bleedDmg: 3, sunderT: 15 }]; })")
    pg.wait_for_timeout(400); pg.screenshot(path='shots/rend.png')
    # Reopening with a run saved: straight back in (no loading card left up, no errors).
    pg.evaluate("__set(s => { s.enemies = []; })"); pg.wait_for_timeout(300)
    pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); pg.reload(); pg.wait_for_timeout(6000)
    back = pg.evaluate("!document.getElementById('overlay').classList.contains('on') && !!window.__game && __game().phase === 'fight'")
    print('reopened straight into the run:', back); pg.screenshot(path='shots/reopen.png')
    if not back: errors.append('reopening with a run saved did not go straight back in')
    print('page errors:', errors or 'none')
    b.close()
srv.shutdown()
sys.exit(1 if errors else 0)
