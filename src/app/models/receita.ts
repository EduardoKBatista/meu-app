export type TipoReceita = 'antibiotico' | 'psicotropico' | 'farmacia_popular';

export interface Receita {
  id?: number;
  nome: string;
  tipo: TipoReceita;
  dataReceita: string;    // data escrita na receita, informada pelo usuário (ISO)
  dataCriacao: string;    // data/hora em que o registro foi cadastrado no app
  dataValidade: string;   // calculada a partir de dataReceita + prazo do tipo
  fotoNomeArquivo: string;
  fotoWebPath?: string;
}