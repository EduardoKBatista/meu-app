import {
  Component,
  OnInit,
  AfterViewInit,
  OnDestroy,
  ElementRef,
  ViewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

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
  ToastController,
  IonFab,
  IonFabButton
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

interface DiaSemana {
  numero: number;
  letra: string;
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
export class LembretesPage implements OnInit, AfterViewInit, OnDestroy {

  lembretes: Lembrete[] = [];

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

  // =====================================================
  // POSICIONAMENTO DO FAB ACIMA DO FOOTER GLOBAL
  // =====================================================

  @ViewChild('fabLembretes', { read: ElementRef })
  fabLembretes!: ElementRef<HTMLElement>;

  constructor(
    private lembretesService: LembretesService,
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

  ngAfterViewInit() {
    this.ajustarPosicaoFab();
    window.addEventListener('resize', this.ajustarPosicaoFab);
  }

  ngOnDestroy() {
    window.removeEventListener('resize', this.ajustarPosicaoFab);
  }

  private ajustarPosicaoFab = () => {
    // pequeno delay para garantir que o footer global já foi renderizado
    setTimeout(() => {
      const footer = document.querySelector('ion-footer') as HTMLElement | null;

      if (!footer || !this.fabLembretes) {
        return;
      }

      const alturaFooter = footer.offsetHeight;

      // 16px de respiro extra acima do footer
      this.fabLembretes.nativeElement.style.marginBottom = `${alturaFooter + 16}px`;
    }, 0);
  };

  carregarLembretes() {
    this.lembretes = this.lembretesService
      .listar()
      .sort((a, b) => a.horario.localeCompare(b.horario));
  }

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
      console.log(JSON.stringify(erro));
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