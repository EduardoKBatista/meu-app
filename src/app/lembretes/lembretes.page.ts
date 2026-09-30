import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ViewWillEnter } from '@ionic/angular';

import {
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
  IonToggle,
  IonLabel,
  IonButton,
  IonIcon,
  IonModal,
  IonButtons,
  IonDatetime,
  IonInput,
  IonTextarea,
  IonFab,
  IonFabButton,
  ToastController
} from '@ionic/angular/standalone';

import { addIcons } from 'ionicons';
import {
  addOutline,
  trashOutline,
  closeOutline,
  alarmOutline
} from 'ionicons/icons';

import { Lembrete } from '../models/lembrete';
import { LembretesService } from '../services/lembretes.service';
import { DosesService } from '../services/doses.service';

interface DiaSemana {
  numero: number;
  letra: string;
}

type StatusDiaHistorico = 'tomado' | 'perdido' | 'pendente' | 'futuro' | 'nao-aplica';

interface DiaHistorico {
  numero: number;
  letra: string;
  status: StatusDiaHistorico;
}

interface LembreteExibicao extends Lembrete {
  historico: DiaHistorico[];
}

interface DoseDoDia extends Lembrete {
  confirmado: boolean;
}

@Component({
  selector: 'app-lembretes',
  standalone: true,
  templateUrl: './lembretes.page.html',
  styleUrls: ['./lembretes.page.scss'],
  imports: [
    CommonModule,
    FormsModule,
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
    IonToggle,
    IonLabel,
    IonButton,
    IonIcon,
    IonModal,
    IonButtons,
    IonDatetime,
    IonInput,
    IonTextarea,
    IonFab,
    IonFabButton
  ]
})
export class LembretesPage implements OnInit, ViewWillEnter {

  lembretes: LembreteExibicao[] = [];
  dosesDeHoje: DoseDoDia[] = [];

  modalAberto = false;
  modoEdicao = false;
  salvando = false;

  medicamento = '';
  descricao = '';
  horarioSelecionado = '07:00';
  diasSelecionados: number[] = [];

  modoDiasEspecificos = false;

  lembreteEditando: Lembrete | null = null;

  diasSemana: DiaSemana[] = [
    { numero: 1, letra: 'D' },
    { numero: 2, letra: 'S' },
    { numero: 3, letra: 'T' },
    { numero: 4, letra: 'Q' },
    { numero: 5, letra: 'Q' },
    { numero: 6, letra: 'S' },
    { numero: 7, letra: 'S' }
  ];

  constructor(
    private lembretesService: LembretesService,
    private dosesService: DosesService,
    private toastController: ToastController
  ) {
    addIcons({
      addOutline,
      trashOutline,
      closeOutline,
      alarmOutline
    });
  }

  async ngOnInit() {
    await this.lembretesService.inicializar();
    this.carregarLembretes();
  }

  async ionViewWillEnter() {
    this.carregarLembretes();
  }

  carregarLembretes() {
    const lista = this.lembretesService
      .listar()
      .sort((a, b) => a.horario.localeCompare(b.horario));

    this.lembretes = lista.map(l => ({
      ...l,
      historico: this.calcularHistoricoDoLembrete(l)
    }));

    this.calcularDosesDeHoje();
  }

  // =====================================================
  // HISTÓRICO DA SEMANA (por lembrete)
  // =====================================================

  private calcularHistoricoDoLembrete(lembrete: Lembrete): DiaHistorico[] {
    if (!lembrete.ativo || lembrete.dias.length === 0 || lembrete.id === undefined) {
      return [];
    }

    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const hojeNumero = hoje.getDay() + 1; // 1=domingo ... 7=sábado

    const domingo = new Date(hoje);
    domingo.setDate(domingo.getDate() - (hojeNumero - 1));

    return this.diasSemana.map(dia => {
      const dataDoDia = new Date(domingo);
      dataDoDia.setDate(domingo.getDate() + (dia.numero - 1));

      if (!lembrete.dias.includes(dia.numero)) {
        return { numero: dia.numero, letra: dia.letra, status: 'nao-aplica' as StatusDiaHistorico };
      }

      if (dataDoDia.getTime() > hoje.getTime()) {
        return { numero: dia.numero, letra: dia.letra, status: 'futuro' as StatusDiaHistorico };
      }

      const confirmado = this.dosesService.confirmadoNaData(lembrete.id!, dataDoDia);

      if (dataDoDia.getTime() === hoje.getTime()) {
        return {
          numero: dia.numero,
          letra: dia.letra,
          status: (confirmado ? 'tomado' : 'pendente') as StatusDiaHistorico
        };
      }

      return {
        numero: dia.numero,
        letra: dia.letra,
        status: (confirmado ? 'tomado' : 'perdido') as StatusDiaHistorico
      };
    });
  }

  /**
   * Toca em um dia do histórico semanal: confirma ou desfaz a dose
   * naquela data exata. Não faz nada em dias futuros ou que não se
   * aplicam a este lembrete.
   */
  async alternarConfirmacaoData(lembrete: LembreteExibicao, dia: DiaHistorico) {
    if (lembrete.id === undefined) {
      return;
    }

    if (dia.status === 'futuro' || dia.status === 'nao-aplica') {
      return;
    }

    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const hojeNumero = hoje.getDay() + 1;

    const domingo = new Date(hoje);
    domingo.setDate(domingo.getDate() - (hojeNumero - 1));

    const dataDoDia = new Date(domingo);
    dataDoDia.setDate(domingo.getDate() + (dia.numero - 1));

    const jaConfirmado = this.dosesService.confirmadoNaData(lembrete.id, dataDoDia);

    if (jaConfirmado) {
      this.dosesService.desfazerConfirmacaoNaData(lembrete.id, dataDoDia);
    } else {
      this.dosesService.confirmarDose(lembrete.id, dataDoDia);
    }

    this.carregarLembretes();
  }

  // =====================================================
  // DOSES DE HOJE
  // =====================================================

  private calcularDosesDeHoje() {
    const hojeNumero = new Date().getDay() + 1;

    const ocorrenciasHoje = this.lembretes.filter(l => {
      if (!l.ativo) {
        return false;
      }

      if (l.dias.length === 0) {
        return true;
      }

      return l.dias.includes(hojeNumero);
    });

    this.dosesDeHoje = ocorrenciasHoje.map(l => ({
      ...l,
      confirmado: this.dosesService.confirmadoHoje(l.id!, l.dias.length === 0)
    }));
  }

  async alternarConfirmacao(dose: DoseDoDia) {
    if (dose.id === undefined) {
      return;
    }

    if (dose.confirmado) {
      this.dosesService.desfazerConfirmacaoHoje(dose.id);
    } else {
      this.dosesService.confirmarDose(dose.id);
    }

    this.carregarLembretes();
  }

  // =====================================================
  // HELPERS GERAIS
  // =====================================================

  private async toast(mensagem: string) {
    const t = await this.toastController.create({
      message: mensagem,
      duration: 2000,
      position: 'bottom',
      buttons: [
        {
          text: 'OK',
          role: 'cancel'
        }
      ]
    });

    await t.present();
  }

  private formatarHorario(valor: string): string {
    if (/^\d{2}:\d{2}$/.test(valor)) {
      return valor;
    }

    const data = new Date(valor);

    if (Number.isNaN(data.getTime())) {
      return '07:00';
    }

    const hh = data.getHours().toString().padStart(2, '0');
    const mm = data.getMinutes().toString().padStart(2, '0');

    return `${hh}:${mm}`;
  }

  private gerarId(): number {
    return Math.floor(Date.now() / 1000);
  }

  // =====================================================
  // NOVO / EDITAR LEMBRETE
  // =====================================================

  novoLembrete() {
    this.modoEdicao = false;
    this.lembreteEditando = null;

    this.medicamento = '';
    this.descricao = '';
    this.horarioSelecionado = '07:00';
    this.diasSelecionados = [];
    this.modoDiasEspecificos = false;

    this.modalAberto = true;
  }

  editarLembrete(lembrete: Lembrete) {
    this.modoEdicao = true;
    this.lembreteEditando = lembrete;

    this.medicamento = lembrete.medicamento;
    this.descricao = lembrete.descricao || '';
    this.horarioSelecionado = lembrete.horario;
    this.diasSelecionados = [...(lembrete.dias || [])];

    this.modoDiasEspecificos =
      this.diasSelecionados.length > 0 &&
      this.diasSelecionados.length < 7;

    this.modalAberto = true;
  }

  fecharModal() {
    if (this.salvando) {
      return;
    }

    this.modalAberto = false;
  }

  selecionarUmaVez() {
    this.modoDiasEspecificos = false;
    this.diasSelecionados = [];
  }

  selecionarTodosDias() {
    this.modoDiasEspecificos = false;

    this.diasSelecionados = [
      1, 2, 3, 4, 5, 6, 7
    ];
  }

  selecionarDiasEspecificos() {
    this.modoDiasEspecificos = true;

    if (this.diasSelecionados.length === 0) {
      this.diasSelecionados = [2];
      return;
    }

    if (this.diasSelecionados.length === 7) {
      this.diasSelecionados = [2];
    }
  }

  toggleDia(dia: number) {
    const index = this.diasSelecionados.indexOf(dia);

    if (index === -1) {
      this.diasSelecionados.push(dia);
    } else {
      this.diasSelecionados.splice(index, 1);
    }
  }

  diaSelecionado(dia: number): boolean {
    return this.diasSelecionados.includes(dia);
  }

  async salvarLembrete() {
    if (this.salvando) {
      return;
    }

    if (!this.medicamento.trim()) {
      await this.toast('Informe o nome do medicamento.');
      return;
    }

    if (!this.horarioSelecionado) {
      await this.toast('Selecione um horário.');
      return;
    }

    this.salvando = true;

    try {
      const horario = this.formatarHorario(this.horarioSelecionado);

      if (this.modoEdicao && this.lembreteEditando) {
        const atualizado: Lembrete = {
          id: this.lembreteEditando.id,
          medicamento: this.medicamento.trim(),
          descricao: this.descricao.trim(),
          horario,
          dias: [...this.diasSelecionados],
          ativo: this.lembreteEditando.ativo
        };

        await this.lembretesService.atualizar(atualizado);
        await this.toast('Lembrete atualizado!');
      } else {
        const novo: Lembrete = {
          id: this.gerarId(),
          medicamento: this.medicamento.trim(),
          descricao: this.descricao.trim(),
          horario,
          dias: [...this.diasSelecionados],
          ativo: true
        };

        await this.lembretesService.adicionar(novo);
        await this.toast('Lembrete criado!');
      }

      this.carregarLembretes();
      this.modalAberto = false;

    } catch (erro) {
      console.error('Erro ao salvar lembrete:', erro);
      await this.toast('Não foi possível salvar o lembrete.');
    } finally {
      this.salvando = false;
    }
  }

  async alternarEstado(lembrete: Lembrete) {
    try {
      await this.lembretesService.alternarEstado(lembrete);
      this.carregarLembretes();
    } catch (erro) {
      console.error('Erro ao alternar estado:', erro);
      await this.toast('Não foi possível alterar o lembrete.');
    }
  }

  async excluirLembrete(lembrete: Lembrete | null) {
    if (!lembrete || lembrete.id === undefined) {
      return;
    }

    const confirmar = confirm(
      `Excluir o lembrete "${lembrete.medicamento}"?`
    );

    if (!confirmar) {
      return;
    }

    try {
      await this.lembretesService.excluir(lembrete.id);

      this.carregarLembretes();
      this.modalAberto = false;

      await this.toast('Lembrete excluído.');
    } catch (erro) {
      console.error('Erro ao excluir lembrete:', erro);
      await this.toast('Não foi possível excluir o lembrete.');
    }
  }

  descricaoDias(lembrete: Lembrete): string {
    const dias = lembrete.dias || [];

    if (dias.length === 0) {
      return 'Uma vez';
    }

    if (dias.length === 7) {
      return 'Todos os dias';
    }

    return dias
      .slice()
      .sort((a, b) => a - b)
      .map(
        d => this.diasSemana.find(
          ds => ds.numero === d
        )?.letra
      )
      .join(' ');
  }
}