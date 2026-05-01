// главный React-компонент FinSaaS — все экраны и реальные вызовы pywebview API

const { useState, useEffect, useMemo, useCallback, useContext, createContext } = React;

// =====================================================================
//   Утилита для вызова Python API через мост pywebview
// =====================================================================

// эта функция ждёт пока window.pywebview.api появится (мост готовится несколько мс)
function waitForApi(timeoutMs = 5000) {
  return new Promise((resolve) => {
    // если мост уже готов — сразу возвращаем
    if (window.pywebview && window.pywebview.api) {
      resolve(window.pywebview.api);
      return;
    }
    const start = Date.now();
    // этот таймер проверяет API каждые 50мс
    const t = setInterval(() => {
      if (window.pywebview && window.pywebview.api) {
        clearInterval(t);
        resolve(window.pywebview.api);
      } else if (Date.now() - start > timeoutMs) {
        clearInterval(t);
        resolve(null);
      }
    }, 50);
  });
}

// эта функция зовёт метод Python API и разворачивает {success,data,error}
async function call(method, ...args) {
  const api = await waitForApi();
  // если моста нет — отдаём фейковый "офлайн" ответ
  if (!api) {
    return { success: false, error: "pywebview мост не инициализирован" };
  }
  const fn = api[method];
  if (typeof fn !== "function") {
    return { success: false, error: `Метод ${method} не найден в API` };
  }
  try {
    const res = await fn(...args);
    // Python всегда возвращает {success, data} или {success:false, error}
    return res || { success: false, error: "Пустой ответ от API" };
  } catch (err) {
    return { success: false, error: String(err) };
  }
}

// удобные обёртки на каждый метод
const apiClient = {
  // КЛИЕНТЫ
  getClients: () => call("get_clients"),
  addClient: (name, email, phone) => call("add_client", name, email, phone),
  deleteClient: (id) => call("delete_client", id),
  // СЧЕТА
  getInvoices: () => call("get_invoices"),
  createInvoice: (clientId, amount, description, date) =>
    call("create_invoice", clientId, amount, description, date),
  updateInvoiceStatus: (id, status) => call("update_invoice_status", id, status),
  deleteInvoice: (id) => call("delete_invoice", id),
  generatePdf: (id) => call("generate_pdf", id),
  // ТРАНЗАКЦИИ
  getTransactions: () => call("get_transactions"),
  addTransaction: (type_, amount, category, title, date) =>
    call("add_transaction", type_, amount, category, title, date),
  // НАПОМИНАНИЯ
  getReminders: () => call("get_reminders"),
  toggleReminder: (id) => call("toggle_reminder", id),
  addReminder: (title, date, type_) => call("add_reminder", title, date, type_),
  // НАСТРОЙКИ
  getSettings: () => call("get_settings"),
  saveSetting: (key, value) => call("save_settings", key, value),
  // ДАШБОРД и экспорт
  getDashboardStats: () => call("get_dashboard_stats"),
  exportCsv: (table) => call("export_csv", table),
};

// =====================================================================
//   i18n — простой контекст с переводами ru/en
// =====================================================================

// дефолтные переводы зашиты прямо в код (на случай если файлы локалей не загрузились)
const FALLBACK_LOCALES = {
  ru: {
    app_name: "FinSaaS",
    search_placeholder: "Поиск...",
    new_invoice: "Новый счёт",
    menu: {
      dashboard: "Дашборд",
      invoices: "Счета",
      clients: "Клиенты",
      finance: "Доходы / Расходы",
      payments: "Платежи",
      analytics: "Аналитика",
      documents: "Документы",
      reminders: "Напоминания",
      settings: "Настройки",
    },
    cards: {
      total_income: "Общий доход",
      total_expense: "Общий расход",
      pending: "Ожидают оплату",
      invoice_count: "Всего счетов",
    },
    chart: { title: "Доход за год" },
    quick: {
      title: "Быстрые действия",
      new_invoice: "Создать счёт",
      add_client: "Добавить клиента",
      upload_doc: "Загрузить документ",
    },
    recent_invoices: "Последние счета",
    all_invoices: "Все счета",
    status: { paid: "Оплачен", pending: "Ожидает", overdue: "Просрочен" },
    invoices: {
      title: "Счета",
      number: "Номер",
      client: "Клиент",
      amount: "Сумма",
      date: "Дата",
      status: "Статус",
      description: "Описание",
      actions: "Действия",
      empty: "Счетов пока нет",
      pdf: "PDF",
      mark_paid: "Отметить оплаченным",
      delete: "Удалить",
      create_title: "Создание счёта",
      submit: "Создать счёт",
    },
    clients: {
      title: "Клиенты",
      name: "Имя",
      email: "Email",
      phone: "Телефон",
      invoices_count: "Счетов",
      total: "Сумма",
      empty: "Клиентов пока нет",
      add: "Добавить клиента",
      delete: "Удалить",
    },
    finance: {
      title: "Доходы / Расходы",
      income: "Доход",
      expense: "Расход",
      type: "Тип",
      category: "Категория",
      amount: "Сумма",
      date: "Дата",
      title_lbl: "Название",
      add: "Добавить транзакцию",
      empty: "Транзакций пока нет",
    },
    reminders: {
      title: "Напоминания",
      add: "Добавить напоминание",
      empty: "Напоминаний пока нет",
      done: "Сделано",
      todo: "В работе",
    },
    settings: {
      title: "Настройки",
      language: "Язык",
      company: "Название компании",
      currency: "Валюта",
      save: "Сохранить",
      saved: "Сохранено",
      export: "Экспорт",
      export_clients: "Экспорт клиентов",
      export_invoices: "Экспорт счетов",
      export_transactions: "Экспорт транзакций",
    },
    common: {
      loading: "Загрузка...",
      error: "Ошибка",
      confirm_delete: "Удалить запись?",
      cancel: "Отмена",
      ok: "OK",
      save: "Сохранить",
      add: "Добавить",
    },
    months: ["Янв","Фев","Мар","Апр","Май","Июн","Июл","Авг","Сен","Окт","Ноя","Дек"],
  },
  en: {
    app_name: "FinSaaS",
    search_placeholder: "Search...",
    new_invoice: "New invoice",
    menu: {
      dashboard: "Dashboard",
      invoices: "Invoices",
      clients: "Clients",
      finance: "Income / Expense",
      payments: "Payments",
      analytics: "Analytics",
      documents: "Documents",
      reminders: "Reminders",
      settings: "Settings",
    },
    cards: {
      total_income: "Total income",
      total_expense: "Total expense",
      pending: "Pending",
      invoice_count: "Invoices",
    },
    chart: { title: "Yearly income" },
    quick: {
      title: "Quick actions",
      new_invoice: "Create invoice",
      add_client: "Add client",
      upload_doc: "Upload document",
    },
    recent_invoices: "Recent invoices",
    all_invoices: "All invoices",
    status: { paid: "Paid", pending: "Pending", overdue: "Overdue" },
    invoices: {
      title: "Invoices",
      number: "Number",
      client: "Client",
      amount: "Amount",
      date: "Date",
      status: "Status",
      description: "Description",
      actions: "Actions",
      empty: "No invoices yet",
      pdf: "PDF",
      mark_paid: "Mark as paid",
      delete: "Delete",
      create_title: "Create invoice",
      submit: "Create invoice",
    },
    clients: {
      title: "Clients",
      name: "Name",
      email: "Email",
      phone: "Phone",
      invoices_count: "Invoices",
      total: "Total",
      empty: "No clients yet",
      add: "Add client",
      delete: "Delete",
    },
    finance: {
      title: "Income / Expense",
      income: "Income",
      expense: "Expense",
      type: "Type",
      category: "Category",
      amount: "Amount",
      date: "Date",
      title_lbl: "Title",
      add: "Add transaction",
      empty: "No transactions yet",
    },
    reminders: {
      title: "Reminders",
      add: "Add reminder",
      empty: "No reminders yet",
      done: "Done",
      todo: "Open",
    },
    settings: {
      title: "Settings",
      language: "Language",
      company: "Company name",
      currency: "Currency",
      save: "Save",
      saved: "Saved",
      export: "Export",
      export_clients: "Export clients",
      export_invoices: "Export invoices",
      export_transactions: "Export transactions",
    },
    common: {
      loading: "Loading...",
      error: "Error",
      confirm_delete: "Delete this record?",
      cancel: "Cancel",
      ok: "OK",
      save: "Save",
      add: "Add",
    },
    months: ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],
  },
};

// контекст языка
const I18nContext = createContext({ t: FALLBACK_LOCALES.ru, lang: "ru", setLang: () => {} });

// провайдер языка — пытается подгрузить файлы locales/{lang}.json, иначе берёт встроенные
function I18nProvider({ children }) {
  const [lang, setLang] = useState("ru");
  const [dict, setDict] = useState(FALLBACK_LOCALES.ru);

  // этот эффект подгружает JSON с переводами при смене языка
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resp = await fetch(`locales/${lang}.json`);
        if (resp.ok) {
          const json = await resp.json();
          if (!cancelled) setDict(json);
          return;
        }
      } catch (e) { /* падает в офлайне — берём фолбэк */ }
      if (!cancelled) setDict(FALLBACK_LOCALES[lang] || FALLBACK_LOCALES.ru);
    })();
    return () => { cancelled = true; };
  }, [lang]);

  // при первой загрузке читаем язык из настроек
  useEffect(() => {
    apiClient.getSettings().then((res) => {
      if (res.success && res.data && res.data.language) {
        setLang(res.data.language === "en" ? "en" : "ru");
      }
    });
  }, []);

  const value = useMemo(() => ({ t: dict, lang, setLang }), [dict, lang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

// маленький хук для перевода
function useT() { return useContext(I18nContext); }

// =====================================================================
//   Иконки lucide через хелпер (используется как <Icon name="search" .../>)
// =====================================================================

// эта функция возвращает SVG-иконку по имени из набора lucide
function Icon({ name, className = "w-5 h-5" }) {
  const svgRef = React.useRef(null);
  // этот эффект рисует svg-иконку через lucide.createIcons
  useEffect(() => {
    if (svgRef.current && window.lucide && window.lucide.createIcons) {
      // принудительно перерисовываем все иконки с data-lucide
      window.lucide.createIcons({ attrs: {} });
    }
  }, [name]);
  return <i ref={svgRef} data-lucide={name} className={className}></i>;
}

// =====================================================================
//   Toast-уведомления (внутри окна)
// =====================================================================

const ToastContext = createContext({ push: () => {} });

function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  // показывает тост
  const push = useCallback((message, type = "info") => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { id, message, type }]);
    // через 3 секунды убираем
    setTimeout(() => {
      setItems((prev) => prev.filter((it) => it.id !== id));
    }, 3000);
  }, []);
  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      <div className="fixed top-4 right-4 z-50 space-y-2">
        {items.map((it) => (
          <div
            key={it.id}
            className={`px-4 py-3 rounded-xl shadow-lg text-sm text-white fade-in ${
              it.type === "error" ? "bg-red-600" :
              it.type === "success" ? "bg-emerald-600" : "bg-slate-800"
            }`}
          >
            {it.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

const useToast = () => useContext(ToastContext);

// =====================================================================
//   Маленький компонент-бейдж статуса счёта
// =====================================================================

function StatusBadge({ status }) {
  const { t } = useT();
  // выбираем цвет и подпись по статусу
  const map = {
    paid:    { cls: "bg-green-100 text-green-700",      label: t.status.paid,    icon: "check-circle-2" },
    pending: { cls: "bg-amber-100 text-amber-700",      label: t.status.pending, icon: "clock" },
    overdue: { cls: "bg-red-100 text-red-700 animate-pulse", label: t.status.overdue, icon: "alert-circle" },
  };
  const m = map[status] || map.pending;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${m.cls}`}>
      <Icon name={m.icon} className="w-3.5 h-3.5" /> {m.label}
    </span>
  );
}

// форматирует число как сумму с валютой
function fmtMoney(value, currency = "€") {
  const n = Number(value || 0);
  return `${n.toLocaleString("ru-RU", { maximumFractionDigits: 2 })} ${currency}`;
}

// =====================================================================
//   Экраны
// =====================================================================

// ---------- Дашборд ----------
function DashboardScreen({ goTo, currency }) {
  const { t } = useT();
  const [stats, setStats] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);

  // загружаем данные при открытии экрана
  useEffect(() => {
    let on = true;
    Promise.all([apiClient.getDashboardStats(), apiClient.getInvoices()]).then(([s, inv]) => {
      if (!on) return;
      if (s.success) setStats(s.data);
      if (inv.success) setInvoices(inv.data || []);
      setLoading(false);
    });
    return () => { on = false; };
  }, []);

  // карточки
  const cards = useMemo(() => {
    if (!stats) return [];
    return [
      { label: t.cards.total_income,  value: fmtMoney(stats.total_income, currency),  icon: "arrow-up-right",   color: "text-green-600",  bg: "bg-green-50" },
      { label: t.cards.total_expense, value: fmtMoney(stats.total_expense, currency), icon: "arrow-down-right", color: "text-red-600",    bg: "bg-red-50" },
      { label: t.cards.pending,       value: fmtMoney(stats.pending_amount, currency),icon: "clock",            color: "text-amber-600",  bg: "bg-amber-50" },
      { label: t.cards.invoice_count, value: String(stats.invoice_count || 0),         icon: "receipt",          color: "text-indigo-600", bg: "bg-indigo-50" },
    ];
  }, [stats, t, currency]);

  // данные для графика по месяцам — превращаем в массив 12 месяцев
  const months = useMemo(() => {
    const arr = new Array(12).fill(0);
    if (stats && stats.monthly_income) {
      // этот цикл раскладывает суммы по индексам месяцев
      for (const m of stats.monthly_income) {
        const idx = parseInt((m.month || "").split("-")[1] || "0", 10) - 1;
        if (idx >= 0 && idx < 12) arr[idx] = m.total;
      }
    }
    return arr;
  }, [stats]);
  const maxMonth = Math.max(1, ...months);

  if (loading) return <Loading />;

  return (
    <div className="space-y-6 fade-in">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card, i) => (
          <div key={i} className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500 mb-1">{card.label}</p>
              <h3 className="text-2xl font-bold text-slate-800">{card.value}</h3>
            </div>
            <div className={`w-12 h-12 rounded-full ${card.bg} flex items-center justify-center ${card.color}`}>
              <Icon name={card.icon} className="w-6 h-6" />
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col">
          <div className="flex items-center justify-between mb-6">
            <h4 className="text-lg font-semibold text-slate-800">{t.chart.title}</h4>
          </div>
          <div className="flex-1 flex items-end justify-between gap-2 px-2 mt-4">
            {months.map((value, i) => (
              <div key={i} className="w-full bg-slate-50 rounded-t-md relative group hover:bg-slate-100 transition-colors h-48">
                <div
                  className="absolute bottom-0 w-full bg-indigo-500 rounded-t-md transition-all duration-500 group-hover:bg-indigo-600"
                  style={{ height: `${(value / maxMonth) * 100}%` }}
                  title={fmtMoney(value, currency)}
                ></div>
              </div>
            ))}
          </div>
          <div className="flex justify-between text-xs text-slate-400 mt-3 px-2">
            {t.months.map((m, i) => <span key={i}>{m}</span>)}
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
          <h4 className="text-lg font-semibold text-slate-800 mb-4">{t.quick.title}</h4>
          <div className="space-y-3">
            <button onClick={() => goTo("create_invoice")} className="w-full flex items-center gap-3 p-4 rounded-xl border border-slate-100 bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-100 transition-all text-slate-700 font-medium text-left">
              <div className="bg-white p-2 rounded-lg shadow-sm"><Icon name="plus" /></div>{t.quick.new_invoice}
            </button>
            <button onClick={() => goTo("clients")} className="w-full flex items-center gap-3 p-4 rounded-xl border border-slate-100 bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-100 transition-all text-slate-700 font-medium text-left">
              <div className="bg-white p-2 rounded-lg shadow-sm"><Icon name="user" /></div>{t.quick.add_client}
            </button>
            <button onClick={() => goTo("documents")} className="w-full flex items-center gap-3 p-4 rounded-xl border border-slate-100 bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-100 transition-all text-slate-700 font-medium text-left">
              <div className="bg-white p-2 rounded-lg shadow-sm"><Icon name="upload" /></div>{t.quick.upload_doc}
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
        <div className="flex items-center justify-between mb-4">
          <h4 className="text-lg font-semibold text-slate-800">{t.recent_invoices}</h4>
          <button onClick={() => goTo("invoices")} className="text-sm text-indigo-600 font-medium flex items-center">
            {t.all_invoices} <Icon name="chevron-right" className="w-4 h-4 ml-1" />
          </button>
        </div>
        {invoices.length === 0 ? (
          <Empty text={t.invoices.empty} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {invoices.slice(0, 3).map((inv) => (
              <div key={inv.id} className="p-4 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition-colors">
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <p className="font-bold text-slate-800">{inv.client_name || "—"}</p>
                    <p className="text-xs text-slate-500">{inv.date}</p>
                  </div>
                  <StatusBadge status={inv.status} />
                </div>
                <div className="text-xl font-bold text-slate-800">{fmtMoney(inv.amount, currency)}</div>
                <div className="text-xs text-slate-500 mt-1">{inv.invoice_number}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- Счета ----------
function InvoicesScreen({ goTo, currency, refreshKey, onRefreshDone }) {
  const { t } = useT();
  const toast = useToast();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // загружает список счетов
  const reload = useCallback(() => {
    setLoading(true);
    apiClient.getInvoices().then((res) => {
      if (res.success) setInvoices(res.data || []);
      setLoading(false);
      if (onRefreshDone) onRefreshDone();
    });
  }, [onRefreshDone]);

  useEffect(() => { reload(); }, [reload, refreshKey]);

  // фильтрация по строке поиска
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return invoices;
    // этот цикл оставляет счета у которых совпадает номер/клиент/описание
    return invoices.filter((i) =>
      [i.invoice_number, i.client_name, i.description]
        .map((x) => (x || "").toLowerCase())
        .some((s) => s.includes(q))
    );
  }, [invoices, search]);

  // меняет статус на "оплачен"
  const markPaid = async (id) => {
    const res = await apiClient.updateInvoiceStatus(id, "paid");
    if (res.success) {
      toast.push(t.invoices.mark_paid + " ✓", "success");
      reload();
    } else toast.push(res.error || t.common.error, "error");
  };

  // удаляет счёт
  const remove = async (id) => {
    if (!window.confirm(t.common.confirm_delete)) return;
    const res = await apiClient.deleteInvoice(id);
    if (res.success) { toast.push("OK", "success"); reload(); }
    else toast.push(res.error || t.common.error, "error");
  };

  // делает PDF и сообщает путь
  const makePdf = async (id) => {
    const res = await apiClient.generatePdf(id);
    if (res.success) toast.push(`PDF: ${res.data.path}`, "success");
    else toast.push(res.error || t.common.error, "error");
  };

  return (
    <div className="space-y-4 fade-in">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-slate-800">{t.invoices.title}</h2>
        <button onClick={() => goTo("create_invoice")} className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2">
          <Icon name="plus" className="w-4 h-4" /> {t.new_invoice}
        </button>
      </div>
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full bg-white border border-slate-200 rounded-xl py-2.5 px-4 text-sm outline-none focus:border-indigo-500"
        placeholder={t.search_placeholder}
      />
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        {loading ? <Loading /> : filtered.length === 0 ? <Empty text={t.invoices.empty} /> : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-3">{t.invoices.number}</th>
                <th className="text-left px-4 py-3">{t.invoices.client}</th>
                <th className="text-left px-4 py-3">{t.invoices.description}</th>
                <th className="text-right px-4 py-3">{t.invoices.amount}</th>
                <th className="text-left px-4 py-3">{t.invoices.date}</th>
                <th className="text-left px-4 py-3">{t.invoices.status}</th>
                <th className="text-right px-4 py-3">{t.invoices.actions}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((inv) => (
                <tr key={inv.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{inv.invoice_number}</td>
                  <td className="px-4 py-3 font-semibold text-slate-800">{inv.client_name || "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{inv.description}</td>
                  <td className="px-4 py-3 text-right font-bold">{fmtMoney(inv.amount, currency)}</td>
                  <td className="px-4 py-3 text-slate-600">{inv.date}</td>
                  <td className="px-4 py-3"><StatusBadge status={inv.status} /></td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1">
                      <button onClick={() => makePdf(inv.id)} title={t.invoices.pdf} className="p-2 rounded-lg hover:bg-indigo-50 text-indigo-600">
                        <Icon name="file-text" className="w-4 h-4" />
                      </button>
                      {inv.status !== "paid" && (
                        <button onClick={() => markPaid(inv.id)} title={t.invoices.mark_paid} className="p-2 rounded-lg hover:bg-emerald-50 text-emerald-600">
                          <Icon name="check" className="w-4 h-4" />
                        </button>
                      )}
                      <button onClick={() => remove(inv.id)} title={t.invoices.delete} className="p-2 rounded-lg hover:bg-red-50 text-red-600">
                        <Icon name="trash-2" className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ---------- Создание счёта ----------
function CreateInvoiceScreen({ goTo, onCreated }) {
  const { t } = useT();
  const toast = useToast();
  const [clients, setClients] = useState([]);
  const [clientId, setClientId] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);

  // подгружаем клиентов чтобы выбрать одного
  useEffect(() => {
    apiClient.getClients().then((res) => {
      if (res.success) {
        const list = res.data || [];
        setClients(list);
        if (list.length > 0) setClientId(String(list[0].id));
      }
    });
  }, []);

  // отправляет форму создания счёта
  const submit = async (e) => {
    e.preventDefault();
    if (!clientId) { toast.push(t.invoices.client + ": ?", "error"); return; }
    setBusy(true);
    const res = await apiClient.createInvoice(parseInt(clientId, 10), parseFloat(amount), description, date);
    setBusy(false);
    if (res.success) {
      toast.push("OK", "success");
      onCreated && onCreated();
      goTo("invoices");
    } else {
      toast.push(res.error || t.common.error, "error");
    }
  };

  return (
    <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-100 p-8 fade-in">
      <h2 className="text-2xl font-bold text-slate-800 mb-6">{t.invoices.create_title}</h2>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-600 mb-1">{t.invoices.client}</label>
          <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500">
            {clients.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-600 mb-1">{t.invoices.amount}</label>
          <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500" required />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-600 mb-1">{t.invoices.description}</label>
          <input value={description} onChange={(e) => setDescription(e.target.value)} className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500" />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-600 mb-1">{t.invoices.date}</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500" />
        </div>
        <div className="flex gap-3 pt-2">
          <button type="submit" disabled={busy} className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50">
            {busy ? t.common.loading : t.invoices.submit}
          </button>
          <button type="button" onClick={() => goTo("invoices")} className="px-5 py-2.5 rounded-xl text-sm font-semibold border border-slate-200">
            {t.common.cancel}
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------- Клиенты ----------
function ClientsScreen({ currency }) {
  const { t } = useT();
  const toast = useToast();
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  // загружает клиентов
  const reload = () => {
    setLoading(true);
    apiClient.getClients().then((r) => {
      if (r.success) setClients(r.data || []);
      setLoading(false);
    });
  };
  useEffect(() => { reload(); }, []);

  // добавляет клиента
  const add = async (e) => {
    e.preventDefault();
    const res = await apiClient.addClient(name, email, phone);
    if (res.success) {
      toast.push("OK", "success");
      setName(""); setEmail(""); setPhone("");
      reload();
    } else toast.push(res.error || t.common.error, "error");
  };

  // удаляет клиента
  const remove = async (id) => {
    if (!window.confirm(t.common.confirm_delete)) return;
    const res = await apiClient.deleteClient(id);
    if (res.success) reload();
    else toast.push(res.error || t.common.error, "error");
  };

  return (
    <div className="space-y-6 fade-in">
      <h2 className="text-2xl font-bold text-slate-800">{t.clients.title}</h2>
      <form onSubmit={add} className="bg-white rounded-2xl border border-slate-100 p-5 grid grid-cols-1 md:grid-cols-4 gap-3">
        <input value={name} onChange={(e)=>setName(e.target.value)} required placeholder={t.clients.name} className="border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500" />
        <input value={email} onChange={(e)=>setEmail(e.target.value)} placeholder={t.clients.email} className="border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500" />
        <input value={phone} onChange={(e)=>setPhone(e.target.value)} placeholder={t.clients.phone} className="border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500" />
        <button type="submit" className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold">{t.clients.add}</button>
      </form>

      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        {loading ? <Loading /> : clients.length === 0 ? <Empty text={t.clients.empty} /> : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-3">{t.clients.name}</th>
                <th className="text-left px-4 py-3">{t.clients.email}</th>
                <th className="text-left px-4 py-3">{t.clients.phone}</th>
                <th className="text-right px-4 py-3">{t.clients.invoices_count}</th>
                <th className="text-right px-4 py-3">{t.clients.total}</th>
                <th className="text-right px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-800">{c.name}</td>
                  <td className="px-4 py-3 text-slate-600">{c.email || "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{c.phone || "—"}</td>
                  <td className="px-4 py-3 text-right">{c.invoice_count}</td>
                  <td className="px-4 py-3 text-right font-bold">{fmtMoney(c.total, currency)}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => remove(c.id)} className="p-2 rounded-lg hover:bg-red-50 text-red-600">
                      <Icon name="trash-2" className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ---------- Финансы (доходы/расходы) ----------
function FinanceScreen({ currency }) {
  const { t } = useT();
  const toast = useToast();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [type_, setType] = useState("income");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  // загружает транзакции
  const reload = () => {
    setLoading(true);
    apiClient.getTransactions().then((r) => {
      if (r.success) setTransactions(r.data || []);
      setLoading(false);
    });
  };
  useEffect(() => { reload(); }, []);

  // добавляет транзакцию
  const add = async (e) => {
    e.preventDefault();
    const res = await apiClient.addTransaction(type_, parseFloat(amount), category, title, date);
    if (res.success) {
      toast.push("OK", "success");
      setAmount(""); setCategory(""); setTitle("");
      reload();
    } else toast.push(res.error || t.common.error, "error");
  };

  return (
    <div className="space-y-6 fade-in">
      <h2 className="text-2xl font-bold text-slate-800">{t.finance.title}</h2>
      <form onSubmit={add} className="bg-white rounded-2xl border border-slate-100 p-5 grid grid-cols-1 md:grid-cols-6 gap-3">
        <select value={type_} onChange={(e)=>setType(e.target.value)} className="border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500">
          <option value="income">{t.finance.income}</option>
          <option value="expense">{t.finance.expense}</option>
        </select>
        <input type="number" step="0.01" value={amount} onChange={(e)=>setAmount(e.target.value)} required placeholder={t.finance.amount} className="border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500" />
        <input value={category} onChange={(e)=>setCategory(e.target.value)} placeholder={t.finance.category} className="border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500" />
        <input value={title} onChange={(e)=>setTitle(e.target.value)} placeholder={t.finance.title_lbl} className="border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500" />
        <input type="date" value={date} onChange={(e)=>setDate(e.target.value)} className="border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500" />
        <button type="submit" className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold">{t.finance.add}</button>
      </form>

      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        {loading ? <Loading /> : transactions.length === 0 ? <Empty text={t.finance.empty} /> : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-3">{t.finance.type}</th>
                <th className="text-left px-4 py-3">{t.finance.title_lbl}</th>
                <th className="text-left px-4 py-3">{t.finance.category}</th>
                <th className="text-right px-4 py-3">{t.finance.amount}</th>
                <th className="text-left px-4 py-3">{t.finance.date}</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((tx) => (
                <tr key={tx.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 rounded text-xs font-semibold ${tx.type === "income" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                      {tx.type === "income" ? t.finance.income : t.finance.expense}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-800">{tx.title || "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{tx.category || "—"}</td>
                  <td className={`px-4 py-3 text-right font-bold ${tx.type === "income" ? "text-green-600" : "text-red-600"}`}>
                    {tx.type === "expense" ? "-" : "+"}{fmtMoney(tx.amount, currency)}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{tx.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ---------- Напоминания ----------
function RemindersScreen() {
  const { t } = useT();
  const toast = useToast();
  const [reminders, setReminders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [type_, setType] = useState("info");

  // загружает напоминания
  const reload = () => {
    setLoading(true);
    apiClient.getReminders().then((r) => {
      if (r.success) setReminders(r.data || []);
      setLoading(false);
    });
  };
  useEffect(() => { reload(); }, []);

  // добавляет напоминание
  const add = async (e) => {
    e.preventDefault();
    const res = await apiClient.addReminder(title, date, type_);
    if (res.success) {
      toast.push("OK", "success");
      setTitle("");
      reload();
    } else toast.push(res.error || t.common.error, "error");
  };

  // переключает done у напоминания
  const toggle = async (id) => {
    const res = await apiClient.toggleReminder(id);
    if (res.success) reload();
  };

  // цвет рамки в зависимости от типа
  const typeColor = (tp) => ({
    info: "border-blue-200 bg-blue-50",
    warning: "border-amber-200 bg-amber-50",
    danger: "border-red-200 bg-red-50",
  }[tp] || "border-slate-200 bg-slate-50");

  return (
    <div className="space-y-6 fade-in">
      <h2 className="text-2xl font-bold text-slate-800">{t.reminders.title}</h2>
      <form onSubmit={add} className="bg-white rounded-2xl border border-slate-100 p-5 grid grid-cols-1 md:grid-cols-4 gap-3">
        <input value={title} onChange={(e)=>setTitle(e.target.value)} required placeholder={t.reminders.title} className="border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500" />
        <input type="date" value={date} onChange={(e)=>setDate(e.target.value)} className="border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500" />
        <select value={type_} onChange={(e)=>setType(e.target.value)} className="border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500">
          <option value="info">info</option>
          <option value="warning">warning</option>
          <option value="danger">danger</option>
        </select>
        <button type="submit" className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold">{t.reminders.add}</button>
      </form>

      {loading ? <Loading /> : reminders.length === 0 ? <Empty text={t.reminders.empty} /> : (
        <div className="space-y-2">
          {reminders.map((r) => (
            <div key={r.id} className={`flex items-center gap-3 p-4 rounded-xl border ${typeColor(r.type)}`}>
              <button onClick={() => toggle(r.id)} className="text-slate-700">
                <Icon name={r.done ? "check-square" : "square"} className="w-5 h-5" />
              </button>
              <div className="flex-1">
                <p className={`font-medium ${r.done ? "line-through text-slate-400" : "text-slate-800"}`}>{r.title}</p>
                <p className="text-xs text-slate-500">{r.date} • {r.type}</p>
              </div>
              <span className="text-xs text-slate-500">{r.done ? t.reminders.done : t.reminders.todo}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- Настройки + экспорт ----------
function SettingsScreen({ onLanguageChange, onSettingsChange }) {
  const { t, lang, setLang } = useT();
  const toast = useToast();
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);

  // подгружаем настройки
  useEffect(() => {
    apiClient.getSettings().then((r) => {
      if (r.success) setSettings(r.data || {});
      setLoading(false);
    });
  }, []);

  // сохраняет одно поле
  const saveField = async (key, value) => {
    const res = await apiClient.saveSetting(key, value);
    if (res.success) {
      toast.push(t.settings.saved, "success");
      setSettings((s) => ({ ...s, [key]: value }));
      // если поменяли язык — обновим контекст немедленно
      if (key === "language") {
        setLang(value === "en" ? "en" : "ru");
        onLanguageChange && onLanguageChange(value);
      }
      onSettingsChange && onSettingsChange();
    } else toast.push(res.error || t.common.error, "error");
  };

  // экспортирует таблицу
  const exportTable = async (table) => {
    const res = await apiClient.exportCsv(table);
    if (res.success) toast.push(`CSV: ${res.data.path}`, "success");
    else toast.push(res.error || t.common.error, "error");
  };

  if (loading) return <Loading />;

  return (
    <div className="space-y-6 fade-in max-w-2xl">
      <h2 className="text-2xl font-bold text-slate-800">{t.settings.title}</h2>

      <div className="bg-white rounded-2xl border border-slate-100 p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-600 mb-1">{t.settings.language}</label>
          <select
            value={settings.language || lang}
            onChange={(e) => saveField("language", e.target.value)}
            className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500"
          >
            <option value="ru">Русский</option>
            <option value="en">English</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-600 mb-1">{t.settings.company}</label>
          <input
            defaultValue={settings.company_name || ""}
            onBlur={(e) => saveField("company_name", e.target.value)}
            className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-600 mb-1">{t.settings.currency}</label>
          <input
            defaultValue={settings.currency || "€"}
            onBlur={(e) => saveField("currency", e.target.value)}
            className="w-full border border-slate-200 rounded-xl p-2.5 outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 p-6">
        <h3 className="font-semibold text-slate-800 mb-3">{t.settings.export}</h3>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => exportTable("clients")} className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm">{t.settings.export_clients}</button>
          <button onClick={() => exportTable("invoices")} className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm">{t.settings.export_invoices}</button>
          <button onClick={() => exportTable("transactions")} className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm">{t.settings.export_transactions}</button>
        </div>
      </div>
    </div>
  );
}

// ---------- Заглушки для разделов которые ещё в работе ----------
function StubScreen({ title }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-10 text-center text-slate-500 fade-in">
      <p className="text-xl font-semibold text-slate-800 mb-2">{title}</p>
      <p className="text-sm">Раздел в разработке</p>
    </div>
  );
}

// общий индикатор загрузки
function Loading() {
  const { t } = useT();
  return <div className="p-8 text-center text-slate-500 text-sm">{t.common.loading}</div>;
}

// общий "ничего нет"
function Empty({ text }) {
  return <div className="p-8 text-center text-slate-400 text-sm">{text}</div>;
}

// =====================================================================
//   Главный компонент с сайдбаром и роутингом по табам
// =====================================================================

function App() {
  const { t, lang, setLang } = useT();
  const [activeTab, setActiveTab] = useState("dashboard");
  const [refreshKey, setRefreshKey] = useState(0);
  const [currency, setCurrency] = useState("€");

  // подгружаем валюту из настроек чтобы показывать её во всех экранах
  const loadCurrency = useCallback(() => {
    apiClient.getSettings().then((r) => {
      if (r.success && r.data) {
        setCurrency(r.data.currency || "€");
      }
    });
  }, []);
  useEffect(() => { loadCurrency(); }, [loadCurrency]);

  // меню
  const menuItems = [
    { id: "dashboard", icon: "layout-dashboard", label: t.menu.dashboard },
    { id: "invoices", icon: "receipt", label: t.menu.invoices },
    { id: "clients", icon: "users", label: t.menu.clients },
    { id: "finance", icon: "wallet", label: t.menu.finance },
    { id: "payments", icon: "credit-card", label: t.menu.payments },
    { id: "analytics", icon: "trending-up", label: t.menu.analytics },
    { id: "documents", icon: "files", label: t.menu.documents },
    { id: "reminders", icon: "bell", label: t.menu.reminders },
    { id: "settings", icon: "settings", label: t.menu.settings },
  ];

  // меняем текущий экран
  const goTo = (tab) => setActiveTab(tab);

  // когда изменили данные — заставляем дочерние экраны перечитаться
  const bumpRefresh = () => setRefreshKey((k) => k + 1);

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 font-sans">
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col z-10">
        <div className="h-20 flex items-center px-8 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2 text-xl font-black tracking-tight text-indigo-600">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white">
              <Icon name="wallet" className="w-5 h-5" />
            </div>
            {t.app_name}
          </div>
        </div>
        <nav className="flex-1 py-6 px-4 space-y-1 overflow-y-auto">
          {menuItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all duration-200 ${
                  isActive ? "bg-indigo-50 text-indigo-700" : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon name={item.icon} className={`w-5 h-5 ${isActive ? "text-indigo-600" : "text-slate-400"}`} />
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="px-4 py-3 text-xs text-slate-400 border-t border-slate-100">
          v0.1 · {lang.toUpperCase()}
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-20 bg-white/80 backdrop-blur-md border-b border-slate-200 flex items-center justify-between px-8 z-10 shrink-0">
          <div className="flex-1 max-w-md">
            <div className="relative group">
              <Icon name="search" className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input type="text" placeholder={t.search_placeholder} className="w-full bg-slate-100 border-transparent focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 rounded-xl py-2.5 pl-11 pr-4 text-sm text-slate-800 transition-all outline-none" />
            </div>
          </div>
          <div className="flex items-center gap-4 ml-4">
            <button onClick={() => goTo("create_invoice")} className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 transition-all shadow-sm shadow-indigo-200">
              <Icon name="plus" className="w-4 h-4" /> {t.new_invoice}
            </button>
            <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 border border-slate-200">
              <Icon name="user" />
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 md:p-8 bg-slate-50/50">
          <div className="max-w-6xl mx-auto pb-10">
            {activeTab === "dashboard"       && <DashboardScreen   goTo={goTo} currency={currency} />}
            {activeTab === "invoices"        && <InvoicesScreen    goTo={goTo} currency={currency} refreshKey={refreshKey} />}
            {activeTab === "create_invoice"  && <CreateInvoiceScreen goTo={goTo} onCreated={bumpRefresh} />}
            {activeTab === "clients"         && <ClientsScreen     currency={currency} />}
            {activeTab === "finance"         && <FinanceScreen     currency={currency} />}
            {activeTab === "reminders"       && <RemindersScreen />}
            {activeTab === "settings"        && <SettingsScreen    onLanguageChange={() => bumpRefresh()} onSettingsChange={loadCurrency} />}
            {activeTab === "payments"        && <StubScreen title={t.menu.payments} />}
            {activeTab === "analytics"       && <StubScreen title={t.menu.analytics} />}
            {activeTab === "documents"       && <StubScreen title={t.menu.documents} />}
          </div>
        </div>
      </main>
    </div>
  );
}

// =====================================================================
//   Точка входа
// =====================================================================

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <I18nProvider>
    <ToastProvider>
      <App />
    </ToastProvider>
  </I18nProvider>
);
