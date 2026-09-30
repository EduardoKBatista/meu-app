export type FormaMedicamento = 'comprimido' | 'gotas' | 'xarope';

export interface Medicamento {
  id?: number;
  nome: string;
  forma: FormaMedicamento;
  quantidadeInicial: number;      // comprimidos, ou mL (xarope e gotas — conteúdo do frasco)
  quantidadePorDose: number;      // comprimidos, mL (xarope) ou GOTAS (gotas) por dose
  gotasPorMl?: number;            // só usado quando forma === 'gotas'. Padrão: 20
  dataCadastro: string;
  lembretesVinculados: number[];
}

export type StatusEstoque = 'ok' | 'medio' | 'baixo' | 'esgotado';