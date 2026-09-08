export type TipoReceita = 'antibiotico' | 'psicotropico' | 'farmacia_popular';

export interface Receita {
  id?: number;
  nome: string;
  tipo: TipoReceita;
  dataCriacao: string;
  dataValidade: string;
  fotoNomeArquivo: string;
  fotoWebPath?: string;
}