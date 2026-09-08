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
  chevronForwardOutline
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
  dataReceita = ''; // formato 'yyyy-MM-dd', vindo do <ion-input type="date">
  salvando = false;

  modalFormAberto = false;
  modalFotoAberto = false;
  fotoSelecionadaUrl = '';

  // =====================================================
  // PAINEL LATERAL "REGISTRO"
  // =====================================================

  painelAberto = false;

  @ViewChild('painelSheet', { read: ElementRef })
  painelSheet!: ElementRef<HTMLElement>;

  @ViewChild('alcaSheet', { read: ElementRef })
  alcaSheet!: ElementRef<HTMLElement>;

  private gesture?: Gesture;

  private readonly LARGURA_CONTEUDO = 260;

  private houveArrasto = false;
  private ignorarProximoClique = false;

  constructor(
    private receitasService: ReceitasService,
    private toastController: ToastController,
    private gestureCtrl: GestureController
  ) {
    addIcons({
      cameraOutline,
      closeOutline,
      trashOutline,
      chevronForwardOutline
    });
  }

  async ngOnInit() {
    await this.receitasService.inicializarNotificacoes();
    await this.carregarReceitas();
  }

  ngAfterViewInit() {
    this.configurarArrasto();
    this.mostrarDicaDeUso();
  }

  ngOnDestroy() {
    this.gesture?.destroy();
  }

  // =====================================================
  // DICA VISUAL: espiadinha automática ao abrir a página
  // =====================================================

  private mostrarDicaDeUso() {
    if (!this.painelSheet) {
      return;
    }

    setTimeout(() => {
      const elemento = this.painelSheet.nativeElement;
      elemento.classList.add('dica-abrir');

      setTimeout(() => {
        elemento.classList.remove('dica-abrir');
      }, 700);
    }, 600);
  }

  // =====================================================
  // ARRASTO HORIZONTAL DO PAINEL
  // =====================================================

  private configurarArrasto() {
    if (!this.painelSheet || !this.alcaSheet) {
      return;
    }

    const elementoPainel = this.painelSheet.nativeElement;

    this.gesture = this.gestureCtrl.create({
      el: this.alcaSheet.nativeElement,
      gestureName: 'arrastar-painel-receitas-lateral',
      direction: 'x',
      threshold: 0,
      disableScroll: true,
      onStart: () => {
        this.houveArrasto = false;
        elementoPainel.classList.add('arrastando');
      },
      onMove: evento => {
        if (Math.abs(evento.deltaX) > 5) {
          this.houveArrasto = true;
        }

        const deslocamentoBase = this.painelAberto
          ? 0
          : -this.LARGURA_CONTEUDO;

        const novoDeslocamento = deslocamentoBase + evento.deltaX;

        const limitado = Math.min(
          Math.max(novoDeslocamento, -this.LARGURA_CONTEUDO),
          0
        );

        elementoPainel.style.transform = `translateX(${limitado}px)`;
      },
      onEnd: evento => {
        elementoPainel.classList.remove('arrastando');
        elementoPainel.style.transform = '';

        if (!this.houveArrasto) {
          return;
        }

        const deslocamentoBase = this.painelAberto
          ? 0
          : -this.LARGURA_CONTEUDO;

        const deslocamentoFinal = deslocamentoBase + evento.deltaX;

        this.painelAberto =
          deslocamentoFinal > -this.LARGURA_CONTEUDO / 2;

        this.ignorarProximoClique = true;
      }
    });

    this.gesture.enable(true);
  }

  alternarPainel() {
    if (this.ignorarProximoClique) {
      this.ignorarProximoClique = false;
      return;
    }

    this.painelAberto = !this.painelAberto;
  }

  // =====================================================
  // CARREGAMENTO DA LISTA
  // =====================================================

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

  private hojeISO(): string {
    const hoje = new Date();
    const ano = hoje.getFullYear();
    const mes = (hoje.getMonth() + 1).toString().padStart(2, '0');
    const dia = hoje.getDate().toString().padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
  }

  // =====================================================
  // FLUXO: TIRAR FOTO -> FORMULÁRIO -> SALVAR
  // =====================================================

  async iniciarNovaReceita() {
    try {
      const foto = await this.receitasService.tirarFoto();

      this.fotoTemporaria = foto;
      this.fotoTemporariaPreview = foto.webPath || '';

      this.nome = '';
      this.tipo = 'antibiotico';
      this.dataReceita = this.hojeISO();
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
      await this.toast('Informe o nome do medicamento.');
      return;
    }

    if (!this.dataReceita) {
      await this.toast('Informe a data da receita.');
      return;
    }

    if (!this.fotoTemporaria) {
      await this.toast('Nenhuma foto capturada.');
      return;
    }

    this.salvando = true;

    try {
      // 'T00:00:00' evita que o fuso horário jogue a data para o dia
      // anterior, o que aconteceria com new Date('yyyy-MM-dd') puro
      const dataReceitaObj = new Date(`${this.dataReceita}T00:00:00`);

      await this.receitasService.adicionar(
        this.nome.trim(),
        this.tipo,
        dataReceitaObj,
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

  // =====================================================
  // VISUALIZAR FOTO EM TELA CHEIA
  // =====================================================

  abrirFoto(receita: Receita) {
    this.fotoSelecionadaUrl = receita.fotoWebPath || '';
    this.modalFotoAberto = true;
  }

  fecharFoto() {
    this.modalFotoAberto = false;
    this.fotoSelecionadaUrl = '';
  }

  // =====================================================
  // EXCLUIR
  // =====================================================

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

  // =====================================================
  // HELPERS PARA O TEMPLATE
  // =====================================================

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