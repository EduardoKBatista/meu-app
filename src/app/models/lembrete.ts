export interface Lembrete {
  id?: number;

  medicamento: string;

  descricao?: string;

  // Formato HH:mm
  horario: string;

  // 1 = domingo
  // 2 = segunda
  // 3 = terça
  // 4 = quarta
  // 5 = quinta
  // 6 = sexta
  // 7 = sábado
  //
  // [] = uma vez
  dias: number[];

  ativo: boolean;
}