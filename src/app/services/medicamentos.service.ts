import { Injectable } from '@angular/core';
import {
  LocalNotifications,
  PermissionStatus
} from '@capacitor/local-notifications';

import { Medicamento, StatusEstoque } from '../models/medicamento';
import { Lembrete } from '../models/lembrete';
import { LembretesService } from './lembretes.service';

@Injectable({
  providedIn: 'root'
})
export class MedicamentosService {

  private readonly chave = 'medicamentos';
  private readonly chaveAlertas = 'medicamentos_alertas_enviados';

  private readonly canalId = 'medicamentos_v1';

  private inicializado = false;

  constructor(private lembretesService: LembretesService) {}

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

    // evita reenviar o mesmo alerta repetidamente a cada vez que a tela é aberta
    if (alertasEnviados.includes(medicamento.id)) {
      return;
    }

    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            // usa um id derivado, para não colidir com ids de lembretes/receitas
            id: medicamento.id + 500000000,
            title: '💊 Estoque baixo',
            body: `Restam apenas ${estoqueAtual} comprimido(s) de "${medicamento.nome}".`,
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
      // se o usuário reabasteceu/editou, permite que um novo alerta
      // seja disparado no futuro, caso o estoque volte a ficar baixo
      this.limparAlertaEnviado(medicamento.id);
    }
  }

  excluir(id: number) {
    const medicamentos = this.listar().filter(m => m.id !== id);
    this.salvarLista(medicamentos);
    this.limparAlertaEnviado(id);
  }

  // =====================================================
  // CÁLCULO DO ESTOQUE ATUAL
  // =====================================================

  /**
   * Conta quantas doses (ocorrências de horário de lembretes vinculados)
   * já aconteceram desde o cadastro do medicamento até agora.
   */
  private calcularDosesConsumidas(medicamento: Medicamento, lembretes: Lembrete[]): number {
  const lembretesVinculados = lembretes.filter(
    l => l.id !== undefined && medicamento.lembretesVinculados.includes(l.id)
  );

  if (lembretesVinculados.length === 0) {
    return 0;
  }

  let totalDoses = 0;

  // lembretes "uma vez" (sem dias da semana): só conta como consumido
  // depois que o horário dele já passou hoje — nunca antes, e nunca mais
  // de uma vez (é um alarme único).
  for (const l of lembretesVinculados) {
    if (l.ativo && l.dias.length === 0) {
      const [h, m] = l.horario.split(':').map(Number);
      const horarioHoje = new Date();
      horarioHoje.setHours(h, m, 0, 0);

      if (horarioHoje.getTime() <= Date.now()) {
        totalDoses += 1;
      }
    }
  }

  // lembretes recorrentes: percorre dia a dia desde o cadastro até hoje
  const recorrentes = lembretesVinculados.filter(l => l.ativo && l.dias.length > 0);

  if (recorrentes.length > 0) {
    const dataInicio = new Date(medicamento.dataCadastro);
    dataInicio.setHours(0, 0, 0, 0);

    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const cursor = new Date(dataInicio);

    while (cursor.getTime() <= hoje.getTime()) {
      const diaSemanaApp = cursor.getDay() + 1;
      const ehHoje = cursor.getTime() === hoje.getTime();

      for (const l of recorrentes) {
        if (!l.dias.includes(diaSemanaApp)) {
          continue;
        }

        if (ehHoje) {
          const [h, m] = l.horario.split(':').map(Number);
          const horarioDose = new Date();
          horarioDose.setHours(h, m, 0, 0);

          if (horarioDose.getTime() <= Date.now()) {
            totalDoses += 1;
          }
        } else {
          totalDoses += 1;
        }
      }

      cursor.setDate(cursor.getDate() + 1);
    }
  }

  return totalDoses;
}

  calcularEstoqueAtual(medicamento: Medicamento, lembretes: Lembrete[]): number {
    const dosesConsumidas = this.calcularDosesConsumidas(medicamento, lembretes);
    const consumoTotal = dosesConsumidas * medicamento.comprimidosPorDose;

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

  /**
   * Verifica todos os medicamentos e dispara alertas para os que estão
   * com estoque baixo ou esgotado, evitando repetir o mesmo alerta.
   */
  async verificarAlertasEstoque(lembretes: Lembrete[]) {
    const medicamentos = this.listar();

    for (const medicamento of medicamentos) {
      const estoqueAtual = this.calcularEstoqueAtual(medicamento, lembretes);
      const status = this.statusEstoque(estoqueAtual, medicamento.quantidadeInicial);

      if (status === 'baixo' || status === 'esgotado') {
        await this.dispararAlertaEstoqueBaixo(medicamento, estoqueAtual);
      }
    }
  }
}