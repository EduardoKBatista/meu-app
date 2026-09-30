import { Injectable } from '@angular/core';
import {
  LocalNotifications,
  PermissionStatus
} from '@capacitor/local-notifications';

import { Medicamento, StatusEstoque, FormaMedicamento } from '../models/medicamento';
import { DosesService } from './doses.service';

@Injectable({
  providedIn: 'root'
})
export class MedicamentosService {

  private readonly chave = 'medicamentos';
  private readonly chaveAlertas = 'medicamentos_alertas_enviados';

  private readonly canalId = 'medicamentos_v1';

  private inicializado = false;

  readonly GOTAS_POR_ML_PADRAO = 20;

  constructor(private dosesService: DosesService) {}

  // =====================================================
  // NOTIFICAÇÕES
  // =====================================================

  async inicializarNotificacoes(): Promise<boolean> {
    if (this.inicializado) {
      return true;
    }

    try {
      let permissao: PermissionStatus =
        await LocalNotifications.checkPermissions();

      if (permissao.display !== 'granted') {
        permissao = await LocalNotifications.requestPermissions();
      }

      if (permissao.display !== 'granted') {
        console.error('Permissão de notificações negada (medicamentos).');
        return false;
      }

      await LocalNotifications.createChannel({
        id: this.canalId,
        name: 'Estoque de medicamentos',
        description: 'Alertas de estoque baixo de medicamentos',
        importance: 4,
        visibility: 1,
        vibration: true
      });

      this.inicializado = true;
      return true;

    } catch (erro) {
      console.error('Erro ao inicializar notificações de medicamentos:', erro);
      return false;
    }
  }

  private async dispararAlertaEstoqueBaixo(medicamento: Medicamento, estoqueAtual: number) {
    if (medicamento.id === undefined) {
      return;
    }

    const alertasEnviados = this.obterAlertasEnviados();

    if (alertasEnviados.includes(medicamento.id)) {
      return;
    }

    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: medicamento.id + 500000000,
            title: '💊 Estoque baixo',
            body: `Restam apenas ${estoqueAtual} ${this.unidade(medicamento.forma, estoqueAtual)} de "${medicamento.nome}".`,
            channelId: this.canalId,
            schedule: {
              at: new Date(Date.now() + 1000)
            }
          }
        ]
      });

      alertasEnviados.push(medicamento.id);
      this.salvarAlertasEnviados(alertasEnviados);

    } catch (erro) {
      console.error('Erro ao disparar alerta de estoque baixo:', erro);
    }
  }

  private obterAlertasEnviados(): number[] {
    const dados = localStorage.getItem(this.chaveAlertas);
    return dados ? JSON.parse(dados) : [];
  }

  private salvarAlertasEnviados(ids: number[]) {
    localStorage.setItem(this.chaveAlertas, JSON.stringify(ids));
  }

  private limparAlertaEnviado(medicamentoId: number) {
    const alertas = this.obterAlertasEnviados().filter(id => id !== medicamentoId);
    this.salvarAlertasEnviados(alertas);
  }

  // =====================================================
  // UNIDADES DE MEDIDA / RÓTULOS POR FORMA
  // =====================================================

  unidade(forma: FormaMedicamento, quantidade: number): string {
    switch (forma) {
      case 'comprimido':
        return quantidade === 1 ? 'comprimido' : 'comprimidos';
      case 'gotas':
        return 'mL';
      case 'xarope':
        return 'mL';
      default:
        return '';
    }
  }

  rotuloForma(forma: FormaMedicamento): string {
    switch (forma) {
      case 'comprimido':
        return 'Comprimido';
      case 'gotas':
        return 'Gotas';
      case 'xarope':
        return 'Xarope';
      default:
        return '';
    }
  }

  rotuloCampoEstoque(forma: FormaMedicamento): string {
    switch (forma) {
      case 'comprimido':
        return 'Quantidade em estoque (comprimidos)';
      case 'gotas':
        return 'Conteúdo do frasco (mL)';
      case 'xarope':
        return 'Quantidade em estoque (mL)';
      default:
        return 'Quantidade em estoque';
    }
  }

  rotuloCampoDose(forma: FormaMedicamento): string {
    switch (forma) {
      case 'comprimido':
        return 'Comprimidos por dose';
      case 'gotas':
        return 'Gotas por dose';
      case 'xarope':
        return 'mL por dose';
      default:
        return 'Quantidade por dose';
    }
  }

  // =====================================================
  // LOCAL STORAGE
  // =====================================================

  listar(): Medicamento[] {
    const dados = localStorage.getItem(this.chave);

    if (!dados) {
      return [];
    }

    try {
      return JSON.parse(dados);
    } catch (erro) {
      console.error('Erro ao ler medicamentos:', erro);
      return [];
    }
  }

  private salvarLista(medicamentos: Medicamento[]) {
    localStorage.setItem(this.chave, JSON.stringify(medicamentos));
  }

  // =====================================================
  // ADICIONAR / ATUALIZAR / EXCLUIR
  // =====================================================

  adicionar(medicamento: Omit<Medicamento, 'id' | 'dataCadastro'>): Medicamento {
    const novo: Medicamento = {
      ...medicamento,
      id: Math.floor(Date.now() / 1000),
      dataCadastro: new Date().toISOString()
    };

    const medicamentos = this.listar();
    medicamentos.push(novo);
    this.salvarLista(medicamentos);

    return novo;
  }

  atualizar(medicamento: Medicamento) {
    const medicamentos = this.listar();
    const index = medicamentos.findIndex(m => m.id === medicamento.id);

    if (index === -1) {
      return;
    }

    medicamentos[index] = medicamento;
    this.salvarLista(medicamentos);

    if (medicamento.id !== undefined) {
      this.limparAlertaEnviado(medicamento.id);
    }
  }

  excluir(id: number) {
    const medicamentos = this.listar().filter(m => m.id !== id);
    this.salvarLista(medicamentos);
    this.limparAlertaEnviado(id);
  }

  // =====================================================
  // CÁLCULO DO ESTOQUE ATUAL — AGORA BASEADO EM CONFIRMAÇÕES REAIS
  // =====================================================

  /**
   * Soma quantas doses foram DE FATO confirmadas pelo usuário
   * (via botão "TOMEI" na notificação ou na lista "Doses de hoje"),
   * para todos os lembretes vinculados, desde o cadastro do medicamento.
   * Não desconta mais nada só porque "o horário passou".
   */
  private calcularDosesConsumidas(medicamento: Medicamento): number {
    const dataInicio = new Date(medicamento.dataCadastro);

    let total = 0;

    for (const lembreteId of medicamento.lembretesVinculados) {
      total += this.dosesService.contarConfirmacoesDesde(lembreteId, dataInicio);
    }

    return total;
  }

  calcularEstoqueAtual(medicamento: Medicamento): number {
    const dosesConsumidas = this.calcularDosesConsumidas(medicamento);

    if (medicamento.forma === 'gotas') {
      const gotasPorMl = medicamento.gotasPorMl || this.GOTAS_POR_ML_PADRAO;

      const gotasConsumidas = dosesConsumidas * medicamento.quantidadePorDose;
      const mlConsumidos = gotasConsumidas / gotasPorMl;

      const restante = medicamento.quantidadeInicial - mlConsumidos;
      return Math.max(0, Math.round(restante * 10) / 10);
    }

    const consumoTotal = dosesConsumidas * medicamento.quantidadePorDose;
    const restante = medicamento.quantidadeInicial - consumoTotal;
    return Math.max(0, restante);
  }

  statusEstoque(estoqueAtual: number, quantidadeInicial: number): StatusEstoque {
    if (estoqueAtual <= 0) {
      return 'esgotado';
    }

    const percentual = estoqueAtual / quantidadeInicial;

    if (percentual <= 0.2) {
      return 'baixo';
    }

    if (percentual <= 0.5) {
      return 'medio';
    }

    return 'ok';
  }

  async verificarAlertasEstoque() {
    const medicamentos = this.listar();

    for (const medicamento of medicamentos) {
      const estoqueAtual = this.calcularEstoqueAtual(medicamento);
      const status = this.statusEstoque(estoqueAtual, medicamento.quantidadeInicial);

      if (status === 'baixo' || status === 'esgotado') {
        await this.dispararAlertaEstoqueBaixo(medicamento, estoqueAtual);
      }
    }
  }
}