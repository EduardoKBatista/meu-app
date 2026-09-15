export interface Medicamento {
  id?: number;
  nome: string;
  quantidadeInicial: number;
  comprimidosPorDose: number;
  dataCadastro: string;
  lembretesVinculados: number[];
}

export type StatusEstoque = 'ok' | 'medio' | 'baixo' | 'esgotado';