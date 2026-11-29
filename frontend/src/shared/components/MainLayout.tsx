import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Outlet, NavLink, useLocation, useMatch, useNavigate } from 'react-router-dom';
import { useAuth } from '../../features/auth/hooks/useAuth';

export const MainLayout = () => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const areaFinanceira = useMatch('/financeiro/*');
    const submenuId = useId();
    const [expansao, setExpansao] = useState<{ caminho: string; aberto: boolean } | null>(null);
    const menuFinanceiroAberto = expansao?.caminho === pathname ? expansao.aberto : Boolean(areaFinanceira);

    const handleLogout = () => {
        logout();
        navigate('/login');
    };

    const navItems = [
        { label: 'Inicio', path: '/dashboard' },
        { label: 'Rebanho', path: '/rebanho' },
        { label: 'Financeiro', path: '/financeiro' },
        { label: 'Pesagens', path: '/pesagens' },
        { label: 'Nutrição', path: '/nutricao' },
        { label: 'Pastagens & Lotação', path: '/pastos' },
        { label: 'Reprodução & Monta', path: '/reproducao' },
    ];

    const classeLink = (ativo: boolean) =>
        `block whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
            ativo ? 'bg-amber-600 text-stone-950 font-bold' : 'text-stone-300 hover:bg-stone-800 hover:text-white'
        }`;

    return (
        <div className="min-h-screen flex flex-col md:flex-row bg-stone-950 text-stone-100">
            {/* Sidebar Lateral */}
            <aside className="w-full md:w-64 md:shrink-0 bg-stone-900 border-b md:border-b-0 md:border-r border-stone-800 flex flex-col">
                <div className="p-6 border-b border-stone-800">
                    <h2 className="text-xl font-black text-amber-500 tracking-wider">JCB PECUÁRIA</h2>
                    <span className="text-xs text-stone-400">Cria • Recria • Engorda</span>
                </div>

                <nav aria-label="Menu principal" className="flex flex-wrap md:block md:flex-1 items-start gap-1.5 p-4 md:space-y-1.5">
                    {navItems.map((item) => item.path === '/financeiro' ? (
                        <div key={item.path}>
                            <button type="button" aria-expanded={menuFinanceiroAberto} aria-controls={submenuId}
                                className={`${classeLink(Boolean(areaFinanceira))} inline-flex w-full items-center justify-between gap-2 text-left`}
                                onClick={() => setExpansao({ caminho: pathname, aberto: !menuFinanceiroAberto })}>
                                Financeiro <ChevronDown size={16} aria-hidden="true"
                                    className={menuFinanceiroAberto ? 'rotate-180' : undefined} />
                            </button>
                            <div id={submenuId} hidden={!menuFinanceiroAberto} className="ml-2 mt-1 space-y-1 border-l border-stone-700 pl-2">
                                <NavLink to="/financeiro/visao-geral" end className={({ isActive }) => classeLink(isActive)}>
                                    Visão geral
                                </NavLink>
                                <NavLink to="/financeiro" end className={({ isActive }) => classeLink(isActive)}>
                                    Lançamentos
                                </NavLink>
                            </div>
                        </div>
                    ) : (
                        <NavLink key={item.path} to={item.path} className={({ isActive }) => classeLink(isActive)}>
                            {item.label}
                        </NavLink>
                    ))}
                </nav>

                <div className="p-4 border-t border-stone-800">
                    <div className="text-xs text-stone-400 mb-2">Operador: {user?.nome}</div>
                    <button
                        onClick={handleLogout}
                        className="w-full text-left px-3 py-2 text-sm text-red-400 hover:bg-red-950/30 rounded-lg transition-colors"
                    >
                        Sair do Sistema
                    </button>
                </div>
            </aside>

            {/* Conteúdo Principal */}
            <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
                <header className="min-h-16 gap-3 border-b border-stone-800 flex flex-wrap items-center justify-between px-4 sm:px-8 bg-stone-900/50">
                    <span className="text-sm text-stone-400">Safra Ativa: 2026/2027</span>
                    <span className="text-xs px-2.5 py-1 bg-emerald-900/50 text-emerald-400 border border-emerald-700 rounded-full">
            Conexão Backend: Online
          </span>
                </header>

                <div className="p-4 sm:p-8">
                    <Outlet />
                </div>
            </main>
        </div>
    );
};
