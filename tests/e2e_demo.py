"""Сквозной прогон четырёх путей демонстрации так, как их прошёл бы проверяющий:
нажимаем только то, что написано в подсказке «Что сделать», и снимаем каждый шаг.
Запуск: python3 tests/e2e_demo.py <путь к index.html> <папка скриншотов>
VIEW=mobile — настоящий телефон 390×844 (без рамки, подсказка — выдвижная панель)."""
import sys, os, re
from playwright.sync_api import sync_playwright, expect

url = 'file://' + os.path.abspath(sys.argv[1])
shots = sys.argv[2]; os.makedirs(shots, exist_ok=True)
VIEW = os.environ.get('VIEW', 'desktop')
MOBILE = VIEW == 'mobile'
SIZES = {'mobile': (390, 844), 'desktop': (1440, 900), 'laptop': (1280, 720), 'wide': (1780, 800)}
log = []
def ok(msg): log.append('OK  ' + msg); print('OK ', msg)

with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = br.new_page(viewport={'width': SIZES[VIEW][0], 'height': SIZES[VIEW][1]}, is_mobile=MOBILE, has_touch=MOBILE)
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(url); pg.evaluate('localStorage.clear()'); pg.reload()
    nr = pg.locator('.narration')
    n = [0]

    def shot(name):
        pg.wait_for_timeout(250)
        pg.evaluate("document.querySelectorAll('.toasts').forEach(t => t.style.visibility='hidden')")
        n[0] += 1
        pg.screenshot(path=f'{shots}/{n[0]:02d}-{name}.png')
        pg.evaluate("document.querySelectorAll('.toasts').forEach(t => t.style.visibility='')")
        bad = pg.evaluate("""() => [...document.querySelectorAll('.device-scroll *, .narration *')].filter(e => { const cs = getComputedStyle(e); return e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 2 && !['auto','scroll','hidden','clip'].includes(cs.overflowX) && cs.display !== 'inline'; }).slice(0, 3).map(e => e.className + ': ' + (e.textContent || '').slice(0, 40))""")
        assert not bad, f'экран {name}: текст не помещается: {bad}'
        sw = pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
        assert sw <= 1, f'экран {name} шире окна на {sw}px'

    FORBIDDEN = ['Спутник', 'CRM', 'Тёплый свет', 'Своём госте', 'Даша', 'Ирина', 'Миша', 'Гуляш', 'Показать пример', 'Из интервью', 'Было', 'Стало']
    def step(title):
        # После действия экран сам не уходит: «Дальше» нажимает зритель, когда посмотрел.
        heading = nr.locator('h3').filter(has_text=title)
        try: heading.first.wait_for(state='attached', timeout=4000)
        except Exception: pass
        if heading.count() == 0:
            nxt = nr.get_by_role('button', name=re.compile('^Дальше')).locator('visible=true')
            try: nxt.first.wait_for(state='visible', timeout=5000)
            except Exception: pass
            if nxt.count():
                nxt.first.click()
                pg.wait_for_timeout(500)
        expect(nr.locator('h3, .nr-next b').filter(has_text=title).first).to_be_attached(timeout=10000)
        pg.wait_for_timeout(700)
        body = nr.evaluate("e => { const c = e.cloneNode(true); c.querySelectorAll('.nr-role, .nr-mini').forEach(x => x.remove()); return c.innerText; }")
        words = [w for w in FORBIDDEN if w in body]
        assert not words, f'шаг «{title}»: в пояснении лишние имена/слова {words}'
        expect(nr.get_by_role('button', name='Вернуться к шагу')).to_have_count(0)
        ok('шаг: ' + title); shot(title)

    # «Взгляд нового пользователя»: перед каждым действием проверяем, что нужная кнопка
    # подсвечена, видна в окне, не закрыта панелью или меню — и что демо не считает, что мы сбились.
    SEEN = '''(e) => {
      const hl = e.classList.contains('demo-now') || !!e.closest('.demo-now') || !!e.querySelector('.demo-now');
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) return 'нулевой размер';
      const x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, 14);
      if (y < 0 || y > innerHeight || x < 0 || x > innerWidth) return 'за пределами окна';
      const t = document.elementFromPoint(x, y);
      if (!t || !(t === e || e.contains(t) || t.contains(e))) return 'перекрыт: ' + (t ? t.className || t.tagName : '—');
      const sc = e.closest('.device-scroll');
      if (sc) { const b = sc.getBoundingClientRect(); if (r.top < b.top - 2 || r.top + 10 > b.bottom) return 'за краем экрана телефона'; }
      return hl ? '' : 'не подсвечена';
    }'''
    guided_n = [0]
    def guided(loc, what):
        last = ''
        for _ in range(12):
            pg.wait_for_timeout(250)
            last = loc.first.evaluate(SEEN)
            if not last: break
        if last: pg.screenshot(path=f'{shots}/FAIL.png')
        assert not last, f'«{what}»: {last}'
        expect(nr.get_by_role('button', name='Вернуться к шагу')).to_have_count(0)
        guided_n[0] += 1
        loc.first.click()

    def example():
        if MOBILE and nr.locator('.nr-toggle', has_text='Шаг и смысл').count():
            nr.locator('.nr-toggle').click()
        nr.get_by_role('button', name='Показать пример').click(); pg.wait_for_timeout(300)
        if MOBILE: nr.locator('.nr-toggle').click()

    def tap(loc):
        if MOBILE:
            try: loc.evaluate("e => e.scrollIntoView({block: 'center'})", timeout=8000)
            except Exception: pass
        loc.click()

    def finale(title):
        expect(pg.get_by_role('heading', name='Что изменилось')).to_be_visible(timeout=10000)
        ok(f'{title}: пройден'); shot(title + ' — итог')

    def start_next(next_title):
        pg.get_by_role('button', name=re.compile('^' + re.escape(next_title))).click()
        expect(pg.get_by_role('heading', name='Что говорили в интервью')).to_be_visible(); shot(next_title + ' — вступление')
        pg.get_by_role('button', name=re.compile('^Начать( ›)?$')).click()

    def nxt():
        nr.get_by_role('button', name=re.compile('Дальше')).locator('visible=true').first.click(); pg.wait_for_timeout(600)

    # ---- Старт: цель и ценность видны сразу
    expect(pg.get_by_role('heading', name=re.compile('Servessa'))).to_be_visible(); shot('старт демонстрации')
    expect(pg.get_by_text(re.compile('Цель:'))).to_be_visible(); ok('на старте видны цель и ценность для ролей')
    expect(pg.get_by_text('Гуляш')).to_have_count(0); ok('нигде нет упоминаний Гуляш')
    pg.get_by_role('button', name=re.compile('Начать демонстрацию')).click()

    def story():
        t = nr.locator('.nr-story').inner_text(); assert len(t) > 120, f'история слишком короткая: {t}'
    # ---- Утро управляющей
    step('Сводка за вчера и итоги недели'); story(); ok('шаг описан как история: кто, что, зачем')
    if not MOBILE: expect(pg.locator('.frame-role')).to_contain_text('Управляющая'); ok('роль видна над экраном')
    expect(pg.locator('[data-demo="pulse"]')).to_contain_text('плана выручки'); ok('Пульс: план выручки, брони, кто на смене, проблемы')
    if not MOBILE: expect(pg.locator('[data-demo="ai-control"]')).to_contain_text('Рекомендация'); ok('ИИ-контроль: отклонения с рекомендациями')
    guided(pg.locator('[data-hl="note-n-sum"]'), 'Сводка за 15 декабря')
    expect(pg.locator('[data-demo="day-summary"]').first).to_contain_text('Выручка'); ok('сводка за день раскрылась')
    guided(pg.locator('[data-hl="note-n-week"]'), 'Итоги недели')
    expect(pg.locator('[data-demo="weekly"]')).to_contain_text('4 из 7'); ok('итоги недели: чек-листы за 7 смен')
    nxt()
    step('Спросить ИИ и поручить'); story()
    guided(pg.locator('[data-hl="ask-delay"]'), 'вопрос ИИ')
    expect(pg.locator('[data-demo="ai-answer"]')).to_contain_text('3 раза'); ok('ответ ИИ согласован с таблицей источников')
    guided(pg.locator('[data-hl="ai-task"]'), 'Поставить задачу менеджеру')
    guided(pg.locator('[data-demo="ask"] [data-hl="task-create"]'), 'Создать задачу')
    step('Что предлагать сегодня'); guided(pg.locator('[data-hl="tag-hit-Чизкейк"]'), 'Хит: Чизкейк')

    # ---- Смены и люди
    step('Планирование загрузки')
    expect(pg.locator('[data-demo="planning"]')).to_contain_text('Не хватает'); ok('планирование: прогноз гостей → сколько людей нужно')
    guided(pg.locator('[data-hl="open-slot-sl-5"]'), 'Открыть смену для выбора')
    step('Официант выбирает смену'); guided(pg.locator('[data-hl="take-sl-5"]'), 'Взять смену')
    step('Вывод на смену')
    expect(pg.locator('[data-demo="roster"]')).to_contain_text('опоздал'); ok('вывод на смену: кто вышел, кто опоздал')
    guided(pg.locator('[data-hl="approve-sl-5-u-olya"]'), 'Подтвердить заявку на смену')

    # ---- Открытие смены
    step('Чек-лист открытия')
    expect(pg.locator('[data-demo="my-plan"]')).to_contain_text('%'); expect(pg.locator('[data-demo="tips"]')).to_be_attached(); ok('официант: личный план и чаевые на главном экране')
    guided(pg.locator('[data-hl="do-open"]'), 'Пройти чек-лист открытия (задача смены)')
    expect(pg.locator('.checklist .role-tag').first).to_be_visible(); ok('у пунктов чек-листа видна ответственная роль')
    guided(pg.locator('#s-1612-c6 .inline-form .btn-primary'), 'Сохранить «Посуда» (предзаполнено)')
    guided(pg.locator('[data-hl="rest-ok"]'), 'Остальные — в порядке')
    step('Менеджер поручает по чек-листу')
    guided(pg.locator('[data-hl^="assign-"]'), 'Поручить')
    guided(pg.locator('[data-demo="checklist-actions"] [data-hl="task-create"]'), 'Создать задачу по чек-листу')

    # ---- Вечер в зале
    step('Хостес: план звонков')
    expect(pg.locator('[data-demo="calls"]')).to_contain_text('в разработке'); ok('хостес: план звонков и плашка речевой аналитики')
    guided(pg.locator('[data-hl="call-done-cl-1"]'), 'Дозвонилась')
    step('Хостес встречает по брони')
    guided(pg.locator('[data-demo="table-4"]'), 'Стол 4')
    expect(pg.locator('.match-ok')).to_be_visible(); ok('гость найден по телефону из брони')
    expect(pg.locator('.gcard')).to_have_count(0); ok('хостес не видит предпочтений гостя')
    guided(pg.locator('[data-hl="open-visit-btn"]'), 'Гости пришли — открыть стол')
    step('Подсказка и ИИ у стола')
    mar = pg.locator('[data-p="Марина"]')
    expect(mar.locator('.p-head')).to_contain_text('орехи'); ok('свёрнутая строка гостя: телефон, постоянный, аллергия')
    expect(mar.locator('.gcard')).to_have_count(0); ok('гости свёрнуты по умолчанию')
    guided(mar.locator('.p-head'), 'открыть Марину')
    expect(mar.locator('.advice-line')).to_have_count(1); ok('у стола одна подсказка, остальное — по «Подробнее»')
    guided(pg.locator('[data-hl="table-ai"]'), 'Спросить ИИ про стол')
    guided(pg.locator('[data-hl="ai-offer"]'), 'Что предложить гостям?')
    expect(pg.locator('[data-demo="table-ai"]')).to_contain_text('Чизкейк'); ok('ИИ предлагает хит дня, отмеченный управляющей')
    guided(pg.locator('[data-hl="ai-add-Марина-Морс облепиховый"]'), '+ в заказ из рекомендации ИИ'); pg.wait_for_timeout(700)
    guided(pg.locator('[data-p="Алина"] .p-head'), 'открыть Алину')
    guided(pg.locator('[data-hl="add-Алина-Грюнер Вельтлинер, бокал"]'), '+ Грюнер у Алины')
    step('Стол 7 ждёт'); guided(pg.locator('[data-hl="signal-wait"]'), 'Долго ждут')
    step('Менеджер подходит к столу')
    expect(pg.locator('[data-hl="signal-wait"]')).to_have_count(0); ok('менеджер не видит кнопку «Позвать менеджера»')
    guided(pg.locator('[data-hl="act-Комплимент: десерт"]'), 'Комплимент: десерт')
    step('Расчёт: итог по гостям')
    expect(pg.locator('[data-p="Марина"] .p-order')).to_contain_text('₽'); ok('сумма заказа по гостю')
    guided(pg.locator('[data-hl="checkout-btn"]'), 'Расчёт')
    expect(pg.locator('.co-total')).to_contain_text('Сумма стола'); ok('расчёт: сумма стола по гостям')
    guided(pg.locator('[data-hl="co-dictate"]'), 'Надиктовать о гостях'); pg.wait_for_timeout(1500)
    guided(pg.locator('[data-hl="co-distribute"]'), 'Разнести по гостям')
    expect(pg.locator('[data-co="Марина"] input[aria-label^="Запомнить"]')).to_have_value(re.compile('любит десерт дня')); ok('ИИ разнёс голос по полям гостей')
    guided(pg.locator('[data-hl="checkout-save"]'), 'Сохранить и закрыть стол')
    step('Мои чаевые')
    expect(pg.locator('[data-demo="tips"]')).to_contain_text('Стол 4'); ok('чаевые со стола 4 в «Мои чаевые»')
    nxt()

    # ---- Конец смены
    step('Чек-лист закрытия')
    guided(pg.locator('[data-hl="do-close"]'), 'Пройти чек-лист закрытия (задача смены)')
    guided(pg.locator('[data-hl="rest-ok"]'), 'Всё в порядке (закрытие)')
    step('Результат по задаче управляющей')
    guided(pg.locator('[data-hl="save-task"]'), 'Сохранить результат (предзаполнен)')
    step('Итог дня голосом')
    guided(pg.locator('[data-hl="my-close-ok"]'), 'Мои пункты — в порядке'); pg.wait_for_timeout(800)
    guided(pg.locator('[data-hl="voice-dictate"]'), 'Надиктовать'); pg.wait_for_timeout(1200)
    guided(pg.locator('[data-hl="voice-parse"]'), 'Разобрать'); pg.wait_for_timeout(1000)
    expect(pg.locator('[data-demo="report-chat"]')).to_contain_text('Кофемашина'); ok('ИИ разобрал голосовой итог на записи')
    guided(pg.locator('[data-hl="report-all-ok"]'), 'Всё верно'); pg.wait_for_timeout(1500)
    guided(pg.locator('[data-hl="rest-no"]'), 'Остальные — нет'); pg.wait_for_timeout(1200)
    expect(pg.locator('[data-demo="checklist-report"]')).to_contain_text('проверил(а)'); ok('в итоге видно, кто что проверил по чек-листам')
    guided(pg.locator('[data-hl="close-shift-btn"]'), 'Передать смену')

    # ---- Следующее утро
    step('Что сделала команда вчера')
    guided(pg.locator('[data-demo="notifications"] li.unread [data-hl^="note-"]'), 'Сводка за 16 декабря')
    expect(pg.locator('[data-demo="day-summary"]').first).to_contain_text('реакция менеджера'); ok('сводка за 16.12 — из действий команды')
    expect(pg.locator('[data-demo="metrics"]')).to_contain_text('Реакция менеджера'); ok('метрики сервиса видны управляющей')
    nxt()
    step('Проверить результат'); guided(pg.locator('[data-hl="verify"]'), 'Проверено')

    # ---- Повторный визит
    step('Гостья пришла снова')
    hint = pg.locator('[data-demo="guest-hint"]')
    expect(hint).to_contain_text('десерт дня'); expect(hint).not_to_contain_text('сухое'); ok('повторный визит: десерт запомнен, напитка подруги нет')
    guided(pg.locator('[data-hl="more-Марина"]'), 'Подробнее')
    guided(pg.locator('[data-hl="edit-p-2"]'), 'Изменить')
    guided(pg.locator('[data-hl="pref-save"]'), 'Сохранить рекомендацию')
    step('Аналитика гостя → задача')
    expect(pg.locator('[data-demo="guest-visits"]')).to_contain_text('Тыквенный суп'); ok('профиль: календарь визитов, что ела, чек')
    guided(pg.locator('[data-hl="rec-task-0"]'), 'Поставить задачу из рекомендации')
    guided(pg.locator('[data-demo="guest-recs"] [data-hl="task-create"]'), 'Создать задачу ко дню рождения')
    fin = nr.get_by_role('button', name=re.compile('^Дальше')).locator('visible=true')
    fin.first.wait_for(state='visible', timeout=5000); fin.first.click()
    expect(pg.get_by_role('heading', name='Что изменилось за день')).to_be_visible(timeout=10000); ok('день пройден'); shot('итог дня')

    # ---- Приложение: устройство по роли, переключатель, состояния
    pg.get_by_role('radio', name='Приложение').click()
    pg.get_by_label('Роль').select_option('u-olya'); pg.goto(url + '#/guests'); pg.wait_for_timeout(600)
    if not MOBILE:
        expect(pg.locator('.phone-box')).to_be_visible(); ok('приложение: официант по умолчанию на телефоне'); shot('приложение — официант')
        pg.get_by_label('Роль').select_option('u-irina'); pg.wait_for_timeout(500)
        expect(pg.locator('.phone-box')).to_have_count(0); ok('приложение: управляющая по умолчанию в вебе')
        pg.get_by_role('radio', name='Телефон').click(); expect(pg.locator('.phone-box')).to_be_visible(); ok('переключатель Веб / Телефон'); shot('приложение — управляющая на телефоне')
        pg.get_by_role('radio', name='Веб').click()
    pg.get_by_label('Роль').select_option('u-irina'); pg.get_by_label('Смена').select_option('s-1712')
    pg.goto(url + '#/settings'); pg.get_by_label(re.compile('Симуляция сбоя')).click(); pg.wait_for_timeout(500)
    pg.goto(url + '#/shift'); tap(pg.locator('.checklist li').nth(0).get_by_role('radio', name='В порядке'))
    expect(pg.get_by_text(re.compile('Нет связи с сервером'))).to_be_visible(timeout=5000); ok('503: сообщение и «Повторить»'); shot('сбой сети')
    pg.goto(url + '#/settings'); pg.get_by_label(re.compile('Симуляция сбоя')).click(); pg.wait_for_timeout(500)
    pg.goto(url + '#/tasks/t-401'); pg.wait_for_timeout(500)
    tap(pg.get_by_role('button', name=re.compile('параллельное изменение'))); pg.wait_for_timeout(900)
    tap(pg.get_by_role('button', name='Отложить')); pg.locator('.drawer textarea').fill('ждём электрика')
    tap(pg.locator('.drawer').get_by_role('button', name='Сохранить'))
    expect(pg.get_by_text('Задачу уже изменили')).to_be_visible(timeout=5000); ok('409: конфликт версии')
    pg.get_by_label('Роль').select_option('u-viktor'); pg.goto(url + '#/')
    expect(pg.get_by_role('heading', name='Проблемы и решения')).to_be_visible(); ok('собственник: сводка из четырёх блоков')
    pg.get_by_label('Роль').select_option('u-olya'); pg.goto(url + '#/tasks/t-401')
    expect(pg.get_by_text('Изменять задачу может исполнитель')).to_be_visible(); ok('официант: чужую задачу менять нельзя')
    pg.get_by_label('Роль').select_option('u-irina'); pg.reload(); pg.goto(url + '#/tasks')
    expect(pg.locator('.row-item').filter(has_text='загрузку горячего')).to_contain_text('Проверена'); ok('после перезагрузки статус сохранён')

    # ---- Неочевидные действия: нажали не то — демо помогает вернуться
    pg.get_by_role('radio', name='Демонстрация').click(); pg.wait_for_timeout(300)
    if pg.get_by_role('button', name='На главную').count(): pg.get_by_role('button', name='На главную').first.click()
    pg.get_by_role('button', name=re.compile('Начать демонстрацию')).click()
    step('Сводка за вчера и итоги недели')
    (pg.locator('.tabbar a', has_text='Задачи').first if MOBILE else pg.locator('.side a', has_text='Задачи').first).click(); pg.wait_for_timeout(500)
    if MOBILE and nr.locator('.nr-toggle', has_text='Шаг и смысл').count(): nr.locator('.nr-toggle').click()
    expect(nr.get_by_role('button', name='Вернуться к шагу')).to_be_visible(); ok('ушли не туда — появилась «Вернуться к шагу»')
    nr.get_by_role('button', name='Вернуться к шагу').click(); pg.wait_for_timeout(500)
    if MOBILE: nr.locator('.nr-toggle').click()
    guided(pg.locator('[data-hl="note-n-sum"]'), 'Сводка после возврата'); ok('после возврата шаг продолжается')
    if MOBILE and nr.locator('.nr-toggle', has_text='Шаг и смысл').count(): nr.locator('.nr-toggle').click()
    nr.get_by_role('button', name='Начать заново').click(); pg.wait_for_timeout(800)
    expect(nr.locator('h3', has_text='Сводка за вчера')).to_be_attached(); ok('«Начать заново» возвращает к началу дня')

    # ---- Остатки старой версии в браузере не ломают экран
    pg.evaluate("""() => { localStorage.setItem('rta-mvp-demo', JSON.stringify({scenarioId:'guest',stepIndex:2,finished:false,collapsed:false,completed:[]}));
      localStorage.setItem('rta-mvp-db', JSON.stringify({schemaVersion:6, visits:[]})); }""")
    pg.reload(); pg.wait_for_timeout(1200)
    expect(pg.get_by_role('heading', name=re.compile('Servessa'))).to_be_visible(); ok('данные старой версии: открывается стартовый экран, а не пустой телефон')
    ok(f'проверено «глазами пользователя»: {guided_n[0]} действий — каждая кнопка подсвечена, видна и не перекрыта')
    print('page errors:', errors)
    assert not errors, errors
    br.close()
open(f'{shots}/e2e-log.txt', 'w').write('\n'.join(log))
