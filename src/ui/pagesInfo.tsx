import { useContext, useState } from 'react';
import { Link } from 'react-router-dom';
import { ADAPTERS } from '../adapters';
import { api } from '../api';
import { MobileContext, mobileNav, webNav } from './nav';
import { useStore } from '../app/store';
import { Badge, Btn, Card, Modal, PRODUCT_NAME } from './common';

export function AboutPage() {
  return (
    <div className="page narrow">
      <h1>О продукте</h1>
      <p className="lead"><b>«{PRODUCT_NAME}»</b> — единый контекст ресторана: что известно о госте и о смене собирается в одном месте и превращается в подсказку официанту, действие менеджера и решение управляющей.</p>
      <p className="muted">Слоган: «Ресторан, который помнит гостя». Миссия: счастливые гости, уверенная команда, прибыльный ресторан.</p>
      <div className="arch">
        <div className="arch-row"><span>Касса (iiko, r_keeper)</span><span>База гостей и лояльность</span><span>Брони</span><span>Отзывы</span><span>Рабочий чат</span><span>Команда: чек-лист, заметка, сигнал</span></div>
        <div className="arch-arrow">↓</div>
        <div className="arch-core"><b>Единый контекст</b><span>гости · визиты · события смены · договорённости · решения и их результат</span></div>
        <div className="arch-arrow">↓</div>
        <div className="arch-row three"><span><b>Официант</b>Что важно про этот стол сейчас</span><span><b>Менеджер смены</b>Сигналы зала в моменте, итог смены</span><span><b>Управляющая</b>Повторы → решение → проверка</span></div>
        <div className="arch-arrow">↓</div>
        <div className="arch-row two"><span>Гость чувствует, что его помнят</span><span>Меньше потерь и ручной координации</span></div>
      </div>
      <Card title="Пути первой версии">
        <ol>
          <li><b>Гость, которого помнят.</b> Бронь → нужный гость из двух совпадений → подсказка официанту с источниками и стоп-листом → заказ по каждому гостю → итог → другой официант видит это через неделю.</li>
          <li><b>Гость ждёт.</b> Официант одной кнопкой зовёт менеджера → менеджер подходит и отмечает, что сделал → факт в истории гостя и в итоге смены. Без оценки официанта.</li>
          <li><b>Смена.</b> Чек-лист → итог собран из кассы, чата и зала → менеджер уточняет то, чего система не знает → утренняя смена принимает.</li>
          <li><b>Повтор → решение.</b> У управляющей не каждая задержка, а «3 раза за неделю» → решение с ответственным и критерием → проверка результата.</li>
          <li><b>Отзыв → действие.</b> Разбор подтверждает человек, отзыв анонимен, из него — корректирующее действие.</li>
        </ol>
      </Card>
      <Card title="Где работает ИИ и где решает человек">
        <div className="scroll"><table className="journal">
          <thead><tr><th>Где</th><th>Что делает ИИ</th><th>Что решает человек</th><th>В прототипе</th></tr></thead>
          <tbody>
            <tr><td>Рабочий чат</td><td>Делит сообщения на события смены</td><td>Менеджер отмечает «верно / не то»</td><td>Пример</td></tr>
            <tr><td>Заметка и голос</td><td>Текст → события с категорией, столом, гостем</td><td>Менеджер подтверждает</td><td>Имитация / в развитии</td></tr>
            <tr><td>Итог смены</td><td>Собирает черновик из кассы, чата, зала</td><td>Менеджер дополняет и передаёт</td><td>Правилами</td></tr>
            <tr><td>Повторы</td><td>Находит одинаковые случаи за период</td><td>Управляющая решает, что менять</td><td>Пример</td></tr>
            <tr><td>Подсказка официанту</td><td>Сводит предпочтения, стоп-лист, аллергию</td><td>Официант учитывает или нет</td><td>Правилами</td></tr>
          </tbody>
        </table></div>
        <p className="muted small">ИИ не назначает задачи, не меняет данные гостя и не оценивает сотрудников.</p>
      </Card>
      <Card title="Развитие (план, не обязательство)">
        <ol>
          <li>Подключение источников: касса (iiko, r_keeper), брони, база гостей, отзывы — только чтение, с согласием и правами</li>
          <li>Команда: график и доступность, обучение</li>
          <li>Экономика: план-факт, учёт посуды с причинами боя, закупки</li>
          <li>Маркетплейс услуг: ремонт, ТО, временный персонал</li>
          <li>Речь и видео — только при правовых основаниях и доказанной точности</li>
        </ol>
      </Card>
      <p className="muted small">Прототип Servessa MVP v1.2. Все данные демонстрационные и вымышленные. Данные «из кассы, CRM, чата» — пример: интеграции не подключены. Эффект на выручку и возвраты гостей не утверждается — его проверяют метрики сервиса в первые месяцы работы.</p>
    </div>
  );
}

export function SettingsPage() {
  const { db, run, refresh } = useStore();
  const [confirm, setConfirm] = useState(false);
  if (!db) return null;
  return (
    <div className="page narrow">
      <h1>Настройки</h1>
      <p className="row wrap"><Link to="/shift">Смена и чек-лист</Link> · <Link to="/journal">Журнал изменений</Link></p>
      <Card title="Проверка состояний">
        <label className="check"><input type="checkbox" checked={db.settings.failWrites} onChange={async (e) => { await api.setFailWrites(e.target.checked); await refresh(); }} /> Симуляция сбоя сети: запись возвращает 503</label>
        <p className="muted small">Конфликт версии (409) — кнопка в карточке задачи. Отказ прав (403) — попробуйте действие под ролью собственника.</p>
      </Card>
      <Card title="Управление демонстрацией">
        <p className="small">Сбросит примеры для всех ролей в этом браузере: столы, задачи, чек-листы и заметки вернутся к началу дня. Данные ресторана здесь не меняются — это служебное действие прототипа.</p>
        <p className="muted small">Данные прототипа хранятся в этом браузере. Режим API: <Badge>{api.mode}</Badge></p>
        <Btn kind="danger" onClick={() => setConfirm(true)}>Сбросить примеры</Btn>
      </Card>
      <Card title="Источники данных">
        <p className="muted">Продукт работает и без интеграций: команда вводит данные сама. На экранах данные «из кассы, CRM, брони, чата» помечены «пример» — так они будут выглядеть после подключения. Адаптеры только читают данные.</p>
        <ul className="plain">{ADAPTERS.map((a) => <li key={a.id}><b>{a.title}</b> <Badge>не подключено</Badge> <span className="muted small">{a.note}</span></li>)}</ul>
      </Card>
      <Card title="В развитии">
        <p className="muted">План мероприятий: остатки, люди на смене, посуда и заказы заранее — за неделю до банкета уже можно заказывать. Подсказки про погоду влияют на нагрузку зала и закупку. Маркетплейс услуг — все заказы в одном окне. Метрики считаются по ходу смены; часть цифр после интеграции придёт из «Мозг». Постоянные дела конца месяца (инвентаризация, уборка) напомним заранее. Диктовка задачи в календарь, закрытие смены перепиской и импорт чата — тоже здесь, не в текущем дне.</p>
      </Card>
      {confirm && (
        <Modal title="Сбросить примеры для всех ролей?" onClose={() => setConfirm(false)} footer={<><Btn kind="danger" onClick={async () => { await run(() => api.reset(), { success: 'Исходные данные восстановлены' }); setConfirm(false); }}>Сбросить</Btn><Btn kind="ghost" onClick={() => setConfirm(false)}>Отмена</Btn></>}>
          <p>Все изменения в этом браузере удалятся, данные вернутся к исходному набору.</p>
        </Modal>
      )}
    </div>
  );
}

/** «Ещё» на телефоне: разделы, которые не поместились во вкладки внизу. */
export function MorePage() {
  const { actor } = useStore();
  const mobile = useContext(MobileContext);
  if (!actor) return null;
  const L = (to: string, t: string, d: string): [string, string, string] => [to, t, d];
  const r = actor.role;
  const DESC: Record<string, string> = {
    '/metrics': 'Сервис за 30 дней и неделя', '/planning': 'Загрузка и смены по дням', '/menu': 'Состав, КБЖУ, пары, ABC', '/base': 'Постоянные гости и история',
    '/roster': 'Кто вышел, заявки на смены', '/shift': 'Открытие, закрытие, санитария', '/guests': 'Брони и визиты', '/journal': 'Кто, что и когда менял', '/ask': 'Вопрос по данным ресторана',
  };
  // На телефоне сначала — разделы веб-меню, которых нет в нижних вкладках. На компьютере их не повторяем.
  const tabs = new Set(mobileNav(r).map(([to]) => to));
  const fromWeb = mobile ? webNav(r).filter(([to]) => to !== '/more' && !tabs.has(to)).map(([to, t]) => L(to, t, DESC[to] ?? '')) : [];
  const extra: [string, string, string][] = [

    ...(r === 'shiftManager' ? [L('/base', 'Гости', 'Постоянные гости и история'), L('/menu', 'Меню', 'Состав, КБЖУ, винные пары'), L('/events', 'События смены', 'Всё, что зафиксировано'), L('/market', 'Маркетплейс услуг', 'В разработке')] : []),
    ...(r === 'waiter' || r === 'bartender' || r === 'host' ? [L('/shift', 'Чек-листы', 'Открытие, закрытие, санитария'), L('/base', 'База гостей', 'Найти гостя и его историю'), L('/menu', 'Меню', 'Состав, КБЖУ, винные пары'), L('/shift/note', 'Заметка о смене', 'Текстом или голосом — разберём на события')] : []),
  ];
  const seen = new Set<string>(); const links = [...fromWeb, ...extra].filter(([to]) => !seen.has(to) && !(!mobile && webNav(r).some(([w]) => w === to)) && (seen.add(to), true));
  // Управляющая: остальные разделы — тремя группами (до любого раздела — два нажатия)
  const groups: [string, [string, string, string][]][] = r === 'manager' ? [
    ['Планирование', [L('/planning', 'Календарь', 'Загрузка и смены по дням'), L('/team', 'Команда', 'Личные планы и выполнение'), L('/roster', 'Вывод на смену', 'Кто вышел, заявки на смены')]],
    ['Гости и зал', [L('/base', 'Гости', 'Постоянные гости и история'), L('/guests', 'Столы', 'Брони и визиты'), L('/menu', 'Меню', 'Состав, КБЖУ, пары, ABC'), L('/setup', 'Настройки зала', 'Подсказки по меню, чек-листы и ответственные')]],
    ['Контроль', [L('/events', 'События смены', 'Всё, что зафиксировано'), L('/journal', 'Журнал изменений', 'Кто, что и когда менял'), L('/market', 'Маркетплейс услуг', 'В разработке: все заказы услуг в одном окне')]],
  ] : [];
  const item = ([to, t, d]: [string, string, string]) => <Link key={to} to={to} className="row-item"><div className="grow"><div className="row-title">{t}</div><div className="row-sub">{d}</div></div><span aria-hidden>›</span></Link>;
  return (
    <div className="page">
      <h1>Ещё</h1>
      {r === 'owner' && <p className="muted small">Режим собственника — только просмотр.</p>}
      {links.length > 0 && <div className="more-list">{links.filter(([to]) => !groups.some(([, g]) => g.some(([x]) => x === to))).map(item)}</div>}
      {groups.map(([title, g]) => <div key={title}><h4>{title}</h4><div className="more-list">{g.map(item)}</div></div>)}
      <h4>Управление демонстрацией</h4>
      <div className="more-list"><Link to="/settings" className="row-item"><div className="grow"><div className="row-title">Настройки прототипа</div><div className="row-sub">Сброс примеров и проверка ошибок — для всех ролей в этом браузере</div></div><span aria-hidden>›</span></Link></div>
    </div>
  );
}
