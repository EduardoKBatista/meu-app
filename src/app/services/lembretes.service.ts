import { Injectable } from '@angular/core';

import {
  LocalNotifications,
  PermissionStatus
} from '@capacitor/local-notifications';

import { Lembrete } from '../models/lembrete';
import { DosesService } from './doses.service';

@Injectable({
  providedIn: 'root'
})
export class LembretesService {

  private readonly chave = 'lembretes';

  private readonly canalId = 'lembretes_v1';

  private readonly actionTypeId = 'ALARME_MEDICAMENTO';

  private inicializado = false;

  constructor(private dosesService: DosesService) {}

  // =====================================================
  // INICIALIZAÇÃO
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
      await this.registrarAcoes();

      // Android 12+
      try {
        const exato = await LocalNotifications.checkExactNotificationSetting();

        if (exato.exact_alarm !== 'granted') {
          console.warn('Alarmes exatos não estão liberados.');
          await LocalNotifications.changeExactNotificationSetting();
        }

      } catch (erro) {
        console.warn('Não foi possível verificar alarmes exatos:', erro);
      }

      // =================================================
      // QUANDO O USUÁRIO CLICA EM UMA AÇÃO
      // =================================================

      await LocalNotifications.addListener(
        'localNotificationActionPerformed',
        async evento => {

          console.log('Ação da notificação:', evento);

          const lembrete = this.encontrarLembretePorNotificacaoId(
            evento.notification.id
          );

          if (evento.actionId === 'TOMEI') {

            if (lembrete && lembrete.id !== undefined) {
              this.dosesService.confirmarDose(lembrete.id, new Date());
              console.log('Dose confirmada via notificação:', lembrete.medicamento);
            }

            await this.removerNotificacaoEntregue(evento.notification);

          } else if (evento.actionId === 'DESLIGAR') {

            console.log('Alarme desligado pelo usuário.');
            await this.removerNotificacaoEntregue(evento.notification);
          }
        }
      );

      // =================================================
      // NOTIFICAÇÃO RECEBIDA
      // =================================================

      await LocalNotifications.addListener(
        'localNotificationReceived',
        notification => {
          console.log('Alarme disparado:', notification);
        }
      );

      this.inicializado = true;
      return true;

    } catch (erro) {
      console.error('Erro ao inicializar notificações:', erro);
      return false;
    }
  }

  private async removerNotificacaoEntregue(notification: any) {
    try {
      await LocalNotifications.removeDeliveredNotifications({
        notifications: [
          {
            id: notification.id,
            title: notification.title || '',
            body: notification.body || ''
          }
        ]
      });
    } catch (erro) {
      console.warn('Não foi possível remover notificação:', erro);
    }
  }

  // =====================================================
  // CANAL ANDROID
  // =====================================================

  private async criarCanal() {
    try {
      await LocalNotifications.createChannel({
        id: this.canalId,
        name: 'Lembretes de medicamentos',
        description: 'Alarmes dos horários dos medicamentos',
        sound: 'alarme.wav',
        importance: 5,
        visibility: 1,
        vibration: true
      });
    } catch (erro) {
      console.error('Erro ao criar canal:', erro);
    }
  }

  // =====================================================
  // AÇÕES DA NOTIFICAÇÃO
  // =====================================================

  private async registrarAcoes() {
    await LocalNotifications.registerActionTypes({
      types: [
        {
          id: this.actionTypeId,
          actions: [
            {
              id: 'TOMEI',
              title: 'TOMEI ✓',
              requiresAuthentication: false,
              foreground: false
            },
            {
              id: 'DESLIGAR',
              title: 'DESLIGAR',
              requiresAuthentication: false,
              foreground: false
            }
          ]
        }
      ]
    });
  }

  // =====================================================
  // LOCAL STORAGE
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
    localStorage.setItem(this.chave, JSON.stringify(lembretes));
  }

  // =====================================================
  // ADICIONAR
  // =====================================================

  async adicionar(lembrete: Lembrete) {
    const lembretes = this.listar();
    lembretes.push(lembrete);
    this.salvarLista(lembretes);

    if (lembrete.ativo) {
      await this.agendar(lembrete);
    }
  }

  // =====================================================
  // ATUALIZAR
  // =====================================================

  async atualizar(lembrete: Lembrete) {
    const lembretes = this.listar();
    const index = lembretes.findIndex(item => item.id === lembrete.id);

    if (index === -1) {
      return;
    }

    await this.cancelar(lembrete);

    lembretes[index] = lembrete;
    this.salvarLista(lembretes);

    if (lembrete.ativo) {
      await this.agendar(lembrete);
    }
  }

  // =====================================================
  // EXCLUIR
  // =====================================================

  async excluir(id: number) {
    const lembretes = this.listar();
    const lembrete = lembretes.find(item => item.id === id);

    if (lembrete) {
      await this.cancelar(lembrete);
    }

    this.salvarLista(lembretes.filter(item => item.id !== id));
  }

  // =====================================================
  // ATIVAR / DESATIVAR
  // =====================================================

  async alternarEstado(lembrete: Lembrete) {
    lembrete.ativo = !lembrete.ativo;
    await this.atualizar(lembrete);
  }

  // =====================================================
  // IDs DAS NOTIFICAÇÕES
  // =====================================================

  private idsDoLembrete(lembrete: Lembrete): number[] {
    if (lembrete.id === undefined) {
      return [];
    }

    if (lembrete.dias.length === 0) {
      return [lembrete.id];
    }

    return lembrete.dias.map((_, index) => lembrete.id! + index + 1);
  }

  /**
   * Dado o id de uma notificação que disparou, encontra a qual
   * Lembrete cadastrado ela pertence (necessário para registrar a dose
   * confirmada no lembrete certo, já que lembretes recorrentes usam
   * vários ids de notificação, um por dia da semana).
   */
  private encontrarLembretePorNotificacaoId(notificacaoId: number): Lembrete | undefined {
    const lembretes = this.listar();

    return lembretes.find(l =>
      this.idsDoLembrete(l).includes(notificacaoId)
    );
  }

  // =====================================================
  // CANCELAR
  // =====================================================

  private async cancelar(lembrete: Lembrete) {
    const ids = this.idsDoLembrete(lembrete);

    if (!ids.length) {
      return;
    }

    try {
      await LocalNotifications.cancel({
        notifications: ids.map(id => ({
          id,
          title: lembrete.medicamento,
          body: lembrete.descricao || 'Lembrete de medicamento'
        }))
      });
    } catch (erro) {
      console.error('Erro ao cancelar notificações:', erro);
    }
  }

  // =====================================================
  // AGENDAR
  // =====================================================

  private async agendar(lembrete: Lembrete) {
    if (lembrete.id === undefined) {
      return;
    }

    const partes = lembrete.horario.split(':').map(Number);
    const hora = partes[0];
    const minuto = partes[1];

    if (Number.isNaN(hora) || Number.isNaN(minuto) || partes.length !== 2) {
      console.error('Horário inválido:', lembrete.horario);
      return;
    }

    // ===================================================
    // UMA VEZ
    // ===================================================

    if (lembrete.dias.length === 0) {
      const agora = new Date();
      const data = new Date();

      data.setHours(hora, minuto, 0, 0);

      if (data <= agora) {
        data.setDate(data.getDate() + 1);
      }

      await LocalNotifications.schedule({
        notifications: [
          {
            id: lembrete.id,
            title: `💊 ${lembrete.medicamento}`,
            body: lembrete.descricao || 'Hora de tomar o medicamento.',
            channelId: this.canalId,
            sound: 'alarme.wav',
            actionTypeId: this.actionTypeId,
            schedule: {
              at: data,
              allowWhileIdle: true
            },
            autoCancel: false
          }
        ]
      });

      console.log('Alarme único agendado:', data);
      return;
    }

    // ===================================================
    // REPETIÇÃO SEMANAL
    // ===================================================

    const notificacoes = lembrete.dias.map((dia, index) => {
      return {
        id: lembrete.id! + index + 1,
        title: `💊 ${lembrete.medicamento}`,
        body: lembrete.descricao || 'Hora de tomar o medicamento.',
        channelId: this.canalId,
        sound: 'alarme.wav',
        actionTypeId: this.actionTypeId,
        schedule: {
          on: {
            weekday: dia,
            hour: hora,
            minute: minuto
          },
          allowWhileIdle: true
        },
        autoCancel: false
      };
    });

    await LocalNotifications.schedule({
      notifications: notificacoes
    });

    console.log('Alarmes recorrentes agendados:', notificacoes);
  }

  // =====================================================
  // VER ALARMES PENDENTES
  // =====================================================

  async pendentes() {
    try {
      const resultado = await LocalNotifications.getPending();
      console.log('Notificações pendentes:', resultado.notifications);
      return resultado.notifications;
    } catch (erro) {
      console.error('Erro ao buscar notificações:', erro);
      return [];
    }
  }
}