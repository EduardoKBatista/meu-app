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
  IonFab,
  IonFabButton,
  IonIcon,
  IonModal,
  IonButtons,
  IonButton,
  IonInput,
  IonSelect,
  IonSelectOption,
  IonItem,
  IonLabel,
  ToastController,
  GestureController,
  Gesture
} from '@ionic/angular/standalone';

import { addIcons } from 'ionicons';
import {
  cameraOutline,
  closeOutline,
  trashOutline,
  chevronUpOutline
} from 'ionicons/icons';

import { Receita, TipoReceita } from '../models/receita';
import { ReceitasService } from '../services/receitas.service';
import { Photo } from '@capacitor/camera';

@Component({
  selector: 'app-receitas',
  standalone: true,
  templateUrl: './receitas.page.html',
  styleUrls: ['./receitas.page.scss'],
  imports: [
    CommonModule,
    FormsModule,
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
    IonFab,
    IonFabButton,
    IonIcon,
    IonModal,
    IonButtons,
    IonButton,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonItem,
    IonLabel
  ]
})
export class ReceitasPage implements OnInit, AfterViewInit, OnDestroy {

  receitas: Receita[] = [];

  fotoTemporaria: Photo | null = null;
  fotoTemporariaPreview = '';

  nome = '';
  tipo: TipoReceita = 'antibiotico';
  salvando = false;

  modalFormAberto = false;
  modalFotoAberto = false;
  fotoSelecionadaUrl = '';

  @ViewChild('painelSheet', { read: ElementRef })
  painelSheet!: ElementRef<HTMLElement>;

  @ViewChild('alcaSheet', { read: ElementRef })
  alcaSheet!: ElementRef<HTMLElement>;

  private gesture?: Gesture;

  private readonly ALTURA_FECHADA = 90;

  // margem de segurança no topo, para o painel aberto nunca
  // encostar no cabeçalho — ajuste este valor se ainda cobrir demais
  private readonly MARGEM_TOPO = 80;

  // calculada dinamicamente em ngAfterViewInit, com base na tela real
  private ALTURA_ABERTA = 420;

  private alturaAtual = this.ALTURA_FECHADA;

  constructor(
    private receitasService: ReceitasService,
    private toastController: ToastController,
    private gestureCtrl: GestureController
  ) {
    addIcons({
      cameraOutline,
      closeOutline,
      trashOutline,
      chevronUpOutline
    });
  }

  async ngOnInit() {
    await this.carregarReceitas();
  }

  ngAfterViewInit() {
    this.calcularAlturaMaxima();
    this.configurarArrasto();

    // recalcula se o usuário girar a tela ou ela for redimensionada
    window.addEventListener('resize', this.calcularAlturaMaxima);
  }

  ngOnDestroy() {
    this.gesture?.destroy();
    window.removeEventListener('resize', this.calcularAlturaMaxima);
  }

  // =====================================================
  // ALTURA MÁXIMA DO PAINEL (calculada com base na tela real)
  // =====================================================

  private calcularAlturaMaxima = () => {
    const alturaTela = window.innerHeight;

    this.ALTURA_ABERTA = alturaTela - this.MARGEM_TOPO;

    // se o painel estava aberto quando a tela mudou de tamanho,
    // reaplica a nova altura máxima
    if (this.alturaAtual > this.ALTURA_FECHADA && this.painelSheet) {
      this.alturaAtual = this.ALTURA_ABERTA;
      this.painelSheet.nativeElement.style.height = `${this.ALTURA_ABERTA}px`;
    }
  };

  // =====================================================
  // ARRASTO / TOQUE DO PAINEL
  // =====================================================

  private configurarArrasto() {
    if (!this.painelSheet || !this.alcaSheet) {
      return;
    }

    const elementoPainel = this.painelSheet.nativeElement;

    elementoPainel.style.height = `${this.ALTURA_FECHADA}px`;

    this.gesture = this.gestureCtrl.create({
      el: this.alcaSheet.nativeElement,
      gestureName: 'arrastar-painel-receitas',
      direction: 'y',
      onMove: evento => {
        const novaAltura = this.alturaAtual - evento.deltaY;

        const alturaLimitada = Math.min(
          Math.max(novaAltura, this.ALTURA_FECHADA),
          this.ALTURA_ABERTA
        );

        elementoPainel.style.height = `${alturaLimitada}px`;
      },
      onEnd: evento => {
        const alturaFinal = this.alturaAtual - evento.deltaY;
        const meio = (this.ALTURA_FECHADA + this.ALTURA_ABERTA) / 2;

        this.alturaAtual =
          alturaFinal > meio ? this.ALTURA_ABERTA : this.ALTURA_FECHADA;

        elementoPainel.style.height = `${this.alturaAtual}px`;
      }
    });

    this.gesture.enable(true);
  }

  alternarPainel() {
    if (!this.painelSheet) {
      return;
    }

    const elementoPainel = this.painelSheet.nativeElement;

    this.alturaAtual =
      this.alturaAtual === this.ALTURA_FECHADA
        ? this.ALTURA_ABERTA
        : this.ALTURA_FECHADA;

    elementoPainel.style.height = `${this.alturaAtual}px`;
  }

  async carregarReceitas() {
    const lista = this.receitasService
      .listar()
      .sort((a: Receita, b: Receita) =>
        a.dataValidade.localeCompare(b.dataValidade)
      );

    for (const receita of lista) {
      receita.fotoWebPath = await this.receitasService.obterCaminhoFoto(
        receita.fotoNomeArquivo
      );
    }

    this.receitas = lista;
  }

  private async toast(mensagem: string) {
    const t = await this.toastController.create({
      message: mensagem,
      duration: 2000,
      position: 'bottom',
      buttons: [{ text: 'OK', role: 'cancel' }]
    });

    await t.present();
  }

  async iniciarNovaReceita() {
    try {
      const foto = await this.receitasService.tirarFoto();

      this.fotoTemporaria = foto;
      this.fotoTemporariaPreview = foto.webPath || '';

      this.nome = '';
      this.tipo = 'antibiotico';
      this.modalFormAberto = true;

    } catch (erro) {
      console.warn('Captura de foto cancelada ou falhou:', erro);
    }
  }

  fecharFormulario() {
    if (this.salvando) {
      return;
    }

    this.modalFormAberto = false;
    this.fotoTemporaria = null;
    this.fotoTemporariaPreview = '';
  }

  async confirmarReceita() {
    if (this.salvando) {
      return;
    }

    if (!this.nome.trim()) {
      await this.toast('Informe o nome da receita.');
      return;
    }

    if (!this.fotoTemporaria) {
      await this.toast('Nenhuma foto capturada.');
      return;
    }

    this.salvando = true;

    try {
      await this.receitasService.adicionar(
        this.nome.trim(),
        this.tipo,
        this.fotoTemporaria
      );

      await this.toast('Receita registrada!');
      await this.carregarReceitas();

      this.modalFormAberto = false;
      this.fotoTemporaria = null;
      this.fotoTemporariaPreview = '';

    } catch (erro) {
      console.error('Erro ao salvar receita:', erro);
      await this.toast('Não foi possível salvar a receita.');
    } finally {
      this.salvando = false;
    }
  }

  abrirFoto(receita: Receita) {
    this.fotoSelecionadaUrl = receita.fotoWebPath || '';
    this.modalFotoAberto = true;
  }

  fecharFoto() {
    this.modalFotoAberto = false;
    this.fotoSelecionadaUrl = '';
  }

  async excluirReceita(receita: Receita, evento: Event) {
    evento.stopPropagation();

    if (receita.id === undefined) {
      return;
    }

    const confirmar = confirm(`Excluir a receita "${receita.nome}"?`);

    if (!confirmar) {
      return;
    }

    try {
      await this.receitasService.excluir(receita.id);
      await this.carregarReceitas();
      await this.toast('Receita excluída.');
    } catch (erro) {
      console.error('Erro ao excluir receita:', erro);
      await this.toast('Não foi possível excluir a receita.');
    }
  }

  estaVencida(receita: Receita): boolean {
    return this.receitasService.estaVencida(receita);
  }

  diasRestantes(receita: Receita): number {
    return this.receitasService.diasRestantes(receita);
  }

  rotuloTipo(tipo: TipoReceita): string {
    switch (tipo) {
      case 'antibiotico':
        return 'Antibiótico (10 dias)';
      case 'psicotropico':
        return 'Psicotrópico (30 dias)';
      case 'farmacia_popular':
        return 'Farmácia popular (180 dias)';
      default:
        return '';
    }
  }
}