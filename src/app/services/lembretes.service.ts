import { Injectable } from '@angular/core';
import {
  LocalNotifications,
  PermissionStatus
} from '@capacitor/local-notifications';

import { Lembrete } from '../models/lembrete';

@Injectable({
  providedIn: 'root'
})
export class LembretesService {

  private readonly chave = 'lembretes';
  private readonly canalId = 'lembretes_v1';
  private inicializado = false;

  // =====================================================
  // INICIALIZAR NOTIFICAÇÕES
  // =====================================================

  async inicializar(): Promise<boolean> {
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
        console.error('Permissão de notificações negada.');
        return false;
      }

      await this.criarCanal();

      try {
        const exato =
          await LocalNotifications.checkExactNotificationSetting();

        if (exato.exact_alarm !== 'granted') {
          await LocalNotifications.changeExactNotificationSetting();
        }
      } catch (erro) {
        console.warn(
          'Não foi possível verificar a configuração de notificação exata:',
          erro
        );
      }

      this.inicializado = true;
      return true;

    } catch (erro) {
      console.error('Erro ao inicializar lembretes:', erro);
      return false;
    }
  }

  private async criarCanal() {
    try {
      await LocalNotifications.createChannel({
        id: this.canalId,
        name: 'Lembretes',
        description: 'Lembretes de medicamentos agendados pelo usuário',
        sound: 'alarme.wav',
        importance: 5,
        visibility: 1,
        vibration: true
      });
    } catch (erro) {
      console.error('Erro ao criar canal de lembretes:', erro);
    }
  }

  // =====================================================
  // CRUD (localStorage)
  // =====================================================

  listar(): Lembrete[] {
    const dados = localStorage.getItem(this.chave);

    if (!dados) {
      return [];
    }

    try {
      return JSON.parse(dados);
    } catch (erro) {
      console.error('Erro ao ler lembretes:', erro);
      return [];
    }
  }

  private salvarLista(lembretes: Lembrete[]) {
    localStorage.setItem(
      this.chave,
      JSON.stringify(lembretes)
    );
  }

  async adicionar(lembrete: Lembrete) {
    const lembretes = this.listar();

    lembretes.push(lembrete);

    this.salvarLista(lembretes);

    if (lembrete.ativo) {
      await this.agendar(lembrete);
    }
  }

  async atualizar(lembrete: Lembrete) {
    const lembretes = this.listar();

    const index = lembretes.findIndex(
      item => item.id === lembrete.id
    );

    if (index === -1) {
      return;
    }

    lembretes[index] = lembrete;

    this.salvarLista(lembretes);

    // Cancela o agendamento antigo e cria um novo,
    // pois horário/dias podem ter mudado.
    await this.cancelar(lembrete);

    if (lembrete.ativo) {
      await this.agendar(lembrete);
    }
  }

  async excluir(id: number) {
    const lembretes = this.listar();

    const lembrete = lembretes.find(
      item => item.id === id
    );

    this.salvarLista(
      lembretes.filter(item => item.id !== id)
    );

    if (lembrete) {
      this.cancelar(lembrete).catch(erro =>
        console.error(
          'Erro ao cancelar lembrete:',
          erro
        )
      );
    }
  }

  async alternarEstado(lembrete: Lembrete) {
    lembrete.ativo = !lembrete.ativo;

    await this.atualizar(lembrete);
  }

  // =====================================================
  // AGENDAMENTO
  // =====================================================

  // Cada lembrete pode gerar mais de uma notificação nativa
  // (uma por dia da semana selecionado). Este método calcula
  // os IDs numéricos usados em cada caso.

  private idsDoLembrete(lembrete: Lembrete): number[] {
    if (lembrete.id === undefined) {
      return [];
    }

    if (lembrete.dias.length === 0) {
      return [lembrete.id];
    }

    return lembrete.dias.map(
      (_, index) => lembrete.id! + index + 1
    );
  }

  private async cancelar(lembrete: Lembrete) {
    const ids = this.idsDoLembrete(lembrete)
      .map(id => ({ id }));

    if (ids.length === 0) {
      return;
    }

    try {
      await LocalNotifications.cancel({
        notifications: ids
      });
    } catch (erro) {
      console.error(
        'Erro ao cancelar notificações:',
        erro
      );
    }
  }

  private async agendar(lembrete: Lembrete) {
    if (lembrete.id === undefined) {
      return;
    }

    const partes = lembrete.horario
      .split(':')
      .map(Number);

    const hora = partes[0];
    const minuto = partes[1];

    if (
      Number.isNaN(hora) ||
      Number.isNaN(minuto) ||
      partes.length !== 2
    ) {
      console.error(
        'Horário inválido, esperado "HH:mm":',
        lembrete.horario
      );

      return;
    }

    // ===================================================
    // LEMBRETE ÚNICO (nenhum dia selecionado)
    // ===================================================

    if (lembrete.dias.length === 0) {
      const agora = new Date();
      const data = new Date();

      data.setHours(hora, minuto, 0, 0);

      // Se o horário já passou hoje, agenda para amanhã.
      if (data <= agora) {
        data.setDate(data.getDate() + 1);
      }

      await LocalNotifications.schedule({
        notifications: [
          {
            id: lembrete.id,
            title: lembrete.medicamento,
            body:
              lembrete.descricao ||
              'Toque para ver o lembrete',
            channelId: this.canalId,
            sound: 'alarme.wav',

            schedule: {
              at: data,
              allowWhileIdle: true
            },

            autoCancel: true
          }
        ]
      });

      return;
    }

    // ===================================================
    // LEMBRETE RECORRENTE (dias específicos da semana)
    // ===================================================

    const notificacoes = lembrete.dias.map(
      (dia, index) => ({
        id: lembrete.id! + index + 1,

        title: lembrete.medicamento,

        body:
          lembrete.descricao ||
          'Toque para ver o lembrete',

        channelId: this.canalId,

        sound: 'alarme.wav',

        schedule: {
          on: {
            weekday: dia,
            hour: hora,
            minute: minuto
          },

          allowWhileIdle: true
        },

        autoCancel: true
      })
    );

    await LocalNotifications.schedule({
      notifications: notificacoes
    });
  }

  // =====================================================
  // DEBUG: VER NOTIFICAÇÕES PENDENTES
  // =====================================================

  async pendentes() {
    try {
      const resultado =
        await LocalNotifications.getPending();

      return resultado.notifications;

    } catch (erro) {
      console.error(
        'Erro ao buscar notificações pendentes:',
        erro
      );

      return [];
    }
  }
}