import { Injectable } from '@angular/core';
import { DoseConfirmada } from '../models/dose-confirmada';

@Injectable({
  providedIn: 'root'
})
export class DosesService {

  private readonly chave = 'doses_confirmadas';

  listar(): DoseConfirmada[] {
    const dados = localStorage.getItem(this.chave);

    if (!dados) {
      return [];
    }

    try {
      return JSON.parse(dados);
    } catch (erro) {
      console.error('Erro ao ler doses confirmadas:', erro);
      return [];
    }
  }

  private salvar(lista: DoseConfirmada[]) {
    localStorage.setItem(this.chave, JSON.stringify(lista));
  }

  confirmarDose(lembreteId: number, dataHora: Date = new Date()) {
    const lista = this.listar();
    lista.push({ lembreteId, dataHora: dataHora.toISOString() });
    this.salvar(lista);
  }

  confirmadoNaData(lembreteId: number, data: Date): boolean {
    const lista = this.listar();
    const dataStr = data.toDateString();

    return lista.some(
      d => d.lembreteId === lembreteId && new Date(d.dataHora).toDateString() === dataStr
    );
  }

  desfazerConfirmacaoNaData(lembreteId: number, data: Date) {
    const lista = this.listar();
    const dataStr = data.toDateString();

    const index = lista.findIndex(
      d => d.lembreteId === lembreteId && new Date(d.dataHora).toDateString() === dataStr
    );

    if (index !== -1) {
      lista.splice(index, 1);
      this.salvar(lista);
    }
  }

  /**
   * Para lembretes "uma vez" (ocorrência única), qualquer confirmação
   * já registrada (em qualquer data) conta como confirmado para sempre.
   * Para lembretes recorrentes, verifica só a data de hoje.
   */
  confirmadoHoje(lembreteId: number, ehOcorrenciaUnica: boolean): boolean {
    if (ehOcorrenciaUnica) {
      const lista = this.listar();
      return lista.some(d => d.lembreteId === lembreteId);
    }

    return this.confirmadoNaData(lembreteId, new Date());
  }

  desfazerConfirmacaoHoje(lembreteId: number) {
    this.desfazerConfirmacaoNaData(lembreteId, new Date());
  }

  contarConfirmacoesDesde(lembreteId: number, desde: Date): number {
    const lista = this.listar();
    return lista.filter(
      d => d.lembreteId === lembreteId && new Date(d.dataHora).getTime() >= desde.getTime()
    ).length;
  }
}