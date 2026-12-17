"""Обход всех экранов приложения (не демо) для каждой роли — на телефоне и в вебе.
Проверяем: экран открылся (не пустой, без ошибок), текст не вылезает за границы, нет упоминаний сторонних брендов.
Запуск: python3 tests/screens_sweep.py <index.html> <папка скриншотов>"""
import sys, os, json
from playwright.sync_api import sync_playwright

url = 'file://' + os.path.abspath(sys.argv[1]); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
ROLES = {'u-irina': ['/', '/ask', '/report', '/metrics', '/base', '/base/g-101', '/base/g-105', '/tasks', '/setup', '/planning', '/team', '/menu', '/roster', '/market', '/guests', '/guests/7', '/events', '/journal', '/more', '/settings'],
         'u-misha': ['/', '/guests', '/guests/7', '/roster', '/report', '/shift', '/tasks', '/base', '/menu', '/events', '/more'],
         'u-olya': ['/', '/guests', '/guests/4', '/guests/7', '/schedule', '/shift', '/shift?k=close', '/tasks', '/base/g-102', '/menu', '/more'],
         'u-dasha': ['/', '/guests', '/guests/4', '/tasks'],
         'u-kostya': ['/', '/guests', '/schedule'],
         'u-viktor': ['/', '/metrics', '/menu', '/base', '/tasks', '/journal']}
FORBID = ['пилот', 'Пилот', 'Свой гость', 'Дело дня']
OVER = """() => [...document.querySelectorAll('.device-scroll *, .screen *')].filter(e => { const cs = getComputedStyle(e);
  return e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 2 && !['auto','scroll','hidden','clip'].includes(cs.overflowX) && cs.display !== 'inline'; })
  .slice(0, 3).map(e => (e.className || e.tagName) + ': ' + (e.textContent || '').slice(0, 40))"""
problems, n = [], 0
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for dev, vp in [('phone', (390, 844)), ('web', (1440, 900))]:
        pg = br.new_page(viewport={'width': vp[0], 'height': vp[1]}, is_mobile=dev == 'phone')
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(url); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(500)
        pg.get_by_role('radio', name='Приложение').click(); pg.wait_for_timeout(300)
        for uid, routes in ROLES.items():
            pg.get_by_label('Роль').select_option(uid); pg.wait_for_timeout(250)
            if dev == 'web': pg.get_by_role('radio', name='Веб').click(); pg.wait_for_timeout(200)
            for r in routes:
                pg.goto(url + '#' + r); pg.wait_for_timeout(450)
                n += 1
                name = f"{dev}-{uid[2:]}-{r.strip('/').replace('/', '_') or 'today'}"
                txt = pg.locator('main, .screen').first.inner_text() if pg.locator('main, .screen').count() else ''
                if len(txt.strip()) < 30: problems.append(f'{name}: пустой экран')
                if 'Экран не открылся' in txt: problems.append(f'{name}: экран упал')
                if 'Гуляш' in pg.content(): problems.append(f'{name}: упоминание Гуляш')
                for w in FORBID:
                    if w in txt: problems.append(f'{name}: осталось слово «{w}»')
                if '0 из 0' in txt or 'нет закрытых визитов' in txt: problems.append(f'{name}: пустые метрики')
                for w in ['Отзывы', 'О продукте', 'Оценка гостей']:
                    if pg.locator('nav').get_by_text(w, exact=True).count(): problems.append(f'{name}: в меню осталось «{w}»')
                bad = pg.evaluate(OVER)
                if bad: problems.append(f'{name}: текст не помещается {bad}')
                pg.screenshot(path=f'{out}/{name}.png')
        if errs: problems.append(f'{dev}: ошибки страницы {errs[:2]}')
        pg.close()
    br.close()
print(f'экранов проверено: {n}'); print('проблем:', len(problems)); print('\n'.join(problems))
open(f'{out}/sweep.txt', 'w').write(f'экранов: {n}\nпроблем: {len(problems)}\n' + '\n'.join(problems))
