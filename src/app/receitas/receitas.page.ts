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
  chevronForwardOutline,
  searchOutline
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
  dataReceita = '';
  salvando = false;

  modalFormAberto = false;

  // =====================================================
  // VISUALIZAÇÃO DA FOTO EM TELA CHEIA (COM ZOOM)
  // =====================================================

  modalFotoAberto = false;
  fotoSelecionadaUrl = '';

  @ViewChild('imagemZoom', { read: ElementRef })
  imagemZoom!: ElementRef<HTMLImageElement>;

  private escalaAtual = 1;
  private readonly ESCALA_MAX = 4;
  private readonly ESCALA_MIN = 1;

  private posX = 0;
  private posY = 0;

  private distanciaInicialPinca = 0;
  private escalaInicialPinca = 1;

  private arrastandoImagem = false;
  private ultimoToqueX = 0;
  private ultimoToqueY = 0;

  private ultimoTapTempo = 0;

  // =====================================================
  // EDIÇÃO
  // =====================================================

  modoEdicao = false;
  receitaEditando: Receita | null = null;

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
      chevronForwardOutline,
      searchOutline
    });
  }

  async ngOnInit() {
    await this.receitasService.inicializarNotificacoes();
    await this.carregarReceitas();

    this.opcoesAntecedencia = this.receitasService.OPCOES_ANTECEDENCIA;
    this.diasAntecedencia = this.receitasService.obterDiasAntecedencia();

    await this.carregarReceitas();
  }

async alterarAntecedencia() {
  await this.receitasService.definirDiasAntecedencia(this.diasAntecedencia);
  await this.toast(`Você será avisado ${this.diasAntecedencia} dia(s) antes do vencimento.`);
}

  ngAfterViewInit() {
    this.configurarArrasto();
    this.mostrarDicaDeUso();
  }

  ngOnDestroy() {
    this.gesture?.destroy();
  }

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
// PREFERÊNCIA DE ANTECEDÊNCIA DO ALERTA
// =====================================================

diasAntecedencia = 3;
opcoesAntecedencia: number[] = [];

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
  // FLUXO: TIRAR FOTO -> FORMULÁRIO -> SALVAR (NOVA RECEITA)
  // =====================================================

  async iniciarNovaReceita() {
    try {
      const foto = await this.receitasService.tirarFoto();

      this.modoEdicao = false;
      this.receitaEditando = null;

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

  // =====================================================
  // FLUXO: EDITAR RECEITA EXISTENTE (via clique na miniatura)
  // =====================================================

  editarReceita(receita: Receita) {
    this.modoEdicao = true;
    this.receitaEditando = receita;

    this.nome = receita.nome;
    this.tipo = receita.tipo;
    this.dataReceita = receita.dataReceita.substring(0, 10);

    this.fotoTemporaria = null;
    this.fotoTemporariaPreview = receita.fotoWebPath || '';

    this.modalFormAberto = true;
  }

  fecharFormulario() {
    if (this.salvando) {
      return;
    }

    this.modalFormAberto = false;
    this.fotoTemporaria = null;
    this.fotoTemporariaPreview = '';
    this.modoEdicao = false;
    this.receitaEditando = null;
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

    if (!this.modoEdicao && !this.fotoTemporaria) {
      await this.toast('Nenhuma foto capturada.');
      return;
    }

    this.salvando = true;

    try {
      const dataReceitaObj = new Date(`${this.dataReceita}T00:00:00`);

      if (this.modoEdicao && this.receitaEditando) {

        await this.receitasService.atualizar(
          this.receitaEditando,
          this.nome.trim(),
          this.tipo,
          dataReceitaObj
        );

        await this.toast('Receita atualizada!');

      } else {

        await this.receitasService.adicionar(
          this.nome.trim(),
          this.tipo,
          dataReceitaObj,
          this.fotoTemporaria!
        );

        await this.toast('Receita registrada!');
      }

      await this.carregarReceitas();

      this.modalFormAberto = false;
      this.fotoTemporaria = null;
      this.fotoTemporariaPreview = '';
      this.modoEdicao = false;
      this.receitaEditando = null;

    } catch (erro) {
      console.error('Erro ao salvar receita:', erro);
      await this.toast('Não foi possível salvar a receita.');
    } finally {
      this.salvando = false;
    }
  }

  async excluirDoFormulario() {
    if (!this.receitaEditando || this.receitaEditando.id === undefined) {
      return;
    }

    const confirmar = confirm(
      `Excluir a receita "${this.receitaEditando.nome}"?`
    );

    if (!confirmar) {
      return;
    }

    try {
      await this.receitasService.excluir(this.receitaEditando.id);
      await this.carregarReceitas();

      this.modalFormAberto = false;
      this.modoEdicao = false;
      this.receitaEditando = null;

      await this.toast('Receita excluída.');

    } catch (erro) {
      console.error('Erro ao excluir receita:', erro);
      await this.toast('Não foi possível excluir a receita.');
    }
  }

  // =====================================================
  // CLIQUE NA MINIATURA -> ABRE EDIÇÃO
  // =====================================================

  abrirFoto(receita: Receita) {
    this.editarReceita(receita);
  }

  // =====================================================
  // BOTÃO DE LUPA -> ABRE FOTO EM TELA CHEIA COM ZOOM
  // =====================================================

  verFotoTelaCheia(url: string, evento: Event) {
    evento.stopPropagation();

    this.fotoSelecionadaUrl = url;
    this.resetarZoom();
    this.modalFotoAberto = true;
  }

  fecharFotoTelaCheia() {
    this.modalFotoAberto = false;
    this.resetarZoom();
  }

  private resetarZoom() {
    this.escalaAtual = 1;
    this.posX = 0;
    this.posY = 0;
    this.aplicarTransformacao();
  }

  private aplicarTransformacao() {
    if (!this.imagemZoom) {
      return;
    }

    this.imagemZoom.nativeElement.style.transform =
      `translate(${this.posX}px, ${this.posY}px) scale(${this.escalaAtual})`;
  }

  // =====================================================
  // GESTOS DE ZOOM: PINÇA (2 DEDOS), ARRASTAR E DUPLO TOQUE
  // =====================================================

  onTouchStart(evento: TouchEvent) {
    if (evento.touches.length === 2) {
      // início da pinça: guarda a distância entre os dois dedos
      this.distanciaInicialPinca = this.calcularDistancia(evento.touches);
      this.escalaInicialPinca = this.escalaAtual;

    } else if (evento.touches.length === 1) {
      const agora = Date.now();

      // duplo toque: alterna entre zoom normal e 2.5x
      if (agora - this.ultimoTapTempo < 300) {
        this.escalaAtual = this.escalaAtual > 1 ? 1 : 2.5;
        this.posX = 0;
        this.posY = 0;
        this.aplicarTransformacao();
        this.ultimoTapTempo = 0;
        return;
      }

      this.ultimoTapTempo = agora;

      // início do arrasto, só permitido quando já há zoom aplicado
      if (this.escalaAtual > 1) {
        this.arrastandoImagem = true;
        this.ultimoToqueX = evento.touches[0].clientX;
        this.ultimoToqueY = evento.touches[0].clientY;
      }
    }
  }

  onTouchMove(evento: TouchEvent) {
    if (evento.touches.length === 2) {
      evento.preventDefault();

      const distanciaAtual = this.calcularDistancia(evento.touches);
      const fator = distanciaAtual / this.distanciaInicialPinca;

      let novaEscala = this.escalaInicialPinca * fator;
      novaEscala = Math.min(Math.max(novaEscala, this.ESCALA_MIN), this.ESCALA_MAX);

      this.escalaAtual = novaEscala;
      this.aplicarTransformacao();

    } else if (evento.touches.length === 1 && this.arrastandoImagem) {
      evento.preventDefault();

      const deltaX = evento.touches[0].clientX - this.ultimoToqueX;
      const deltaY = evento.touches[0].clientY - this.ultimoToqueY;

      this.posX += deltaX;
      this.posY += deltaY;

      this.ultimoToqueX = evento.touches[0].clientX;
      this.ultimoToqueY = evento.touches[0].clientY;

      this.aplicarTransformacao();
    }
  }

  onTouchEnd(evento: TouchEvent) {
    this.arrastandoImagem = false;

    // se o usuário beliscou "para dentro" além do normal, volta suavemente ao mínimo
    if (this.escalaAtual < 1) {
      this.escalaAtual = 1;
      this.posX = 0;
      this.posY = 0;
      this.aplicarTransformacao();
    }
  }

  private calcularDistancia(toques: TouchList): number {
    const dx = toques[0].clientX - toques[1].clientX;
    const dy = toques[0].clientY - toques[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  // =====================================================
  // EXCLUIR (a partir da galeria, botão de lixeira na miniatura)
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