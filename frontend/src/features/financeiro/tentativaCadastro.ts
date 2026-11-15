const nome = '@jcb:financeiro:tentativa';
export interface TentativaCadastro { chaveOperacao: string; estado: 'pendente' | 'conflito' }
export function lerTentativa(): TentativaCadastro | null {
    const texto = sessionStorage.getItem(nome);
    if (!texto) return null;
    const valor: unknown = JSON.parse(texto);
    if (typeof valor !== 'object' || !valor || !('chaveOperacao' in valor) || !('estado' in valor)
        || typeof valor.chaveOperacao !== 'string' || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(valor.chaveOperacao)
        || (valor.estado !== 'pendente' && valor.estado !== 'conflito')) throw new Error('Identificação de tentativa inválida.');
    return { chaveOperacao: valor.chaveOperacao, estado: valor.estado };
}
export function guardarTentativa(chaveOperacao: string, estado: TentativaCadastro['estado'] = 'pendente') {
    sessionStorage.setItem(nome, JSON.stringify({ chaveOperacao, estado }));
}
export function limparTentativa() { sessionStorage.removeItem(nome); }
