export interface Lembrete {
  id?: number;

  // Nome do medicamento
  medicamento: string;

  // Descrição opcional
  descricao?: string;

  // Formato "HH:mm", ex: "07:30"
  horario: string;

  // Dias da semana em que o lembrete se repete.
  // 1 = domingo
  // 2 = segunda
  // 3 = terça
  // 4 = quarta
  // 5 = quinta
  // 6 = sexta
  // 7 = sábado
  //
  // Array vazio = lembrete único.
  dias: number[];

  // Indica se o lembrete está ativo.
  ativo: boolean;
}