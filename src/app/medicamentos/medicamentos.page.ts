import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ViewWillEnter } from '@ionic/angular';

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
  IonItem,
  IonLabel,
  IonCheckbox,
  IonSelect,
  IonSelectOption,
  ToastController
} from '@ionic/angular/standalone';

import { addIcons } from 'ionicons';
import {
  addOutline,
  closeOutline,
  trashOutline,
  medkitOutline,
  alarmOutline
} from 'ionicons/icons';

import { Medicamento, StatusEstoque, FormaMedicamento } from '../models/medicamento';
import { Lembrete } from '../models/lembrete';
import { MedicamentosService } from '../services/medicamentos.service';
import { LembretesService } from '../services/lembretes.service';
import { Browser } from '@capacitor/browser';

interface MedicamentoComEstoque extends Medicamento {
  estoqueAtual: number;
  status: StatusEstoque;
  lembretesInfo: Lembrete[];
}

@Component({
  selector: 'app-medicamentos',
  standalone: true,
  templateUrl: './medicamentos.page.html',
  styleUrls: ['./medicamentos.page.scss'],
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
    IonItem,
    IonLabel,
    IonCheckbox,
    IonSelect,
    IonSelectOption
  ]
})
export class MedicamentosPage implements OnInit, ViewWillEnter {

  medicamentos: MedicamentoComEstoque[] = [];
  lembretes: Lembrete[] = [];

  modalAberto = false;
  modoEdicao = false;
  salvando = false;

  medicamentoEditando: Medicamento | null = null;

  nome = '';
  forma: FormaMedicamento = 'comprimido';
  quantidadeInicial: number | null = null;
  quantidadePorDose: number | null = 1;
  gotasPorMl: number | null = 20;
  lembretesSelecionados: number[] = [];

  constructor(
    private medicamentosService: MedicamentosService,
    private lembretesService: LembretesService,
    private toastController: ToastController
  ) {
    addIcons({
      addOutline,
      closeOutline,
      trashOutline,
      medkitOutline,
      alarmOutline
    });
  }

  async ngOnInit() {
    await this.medicamentosService.inicializarNotificacoes();
    await this.carregarTudo();
  }

  async ionViewWillEnter() {
    await this.carregarTudo();
  }

  async carregarTudo() {
    this.lembretes = this.lembretesService.listar();

    const lista = this.medicamentosService.listar();

    this.medicamentos = lista.map((medicamento: Medicamento) => {
      const estoqueAtual = this.medicamentosService.calcularEstoqueAtual(medicamento);

      const status = this.medicamentosService.statusEstoque(
        estoqueAtual,
        medicamento.quantidadeInicial
      );

      const lembretesInfo = this.lembretes.filter(
        l => l.id !== undefined && medicamento.lembretesVinculados.includes(l.id)
      );

      return { ...medicamento, estoqueAtual, status, lembretesInfo };
    });

    await this.medicamentosService.verificarAlertasEstoque();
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

  // =====================================================
  // NOVO / EDITAR
  // =====================================================

  novoMedicamento() {
    this.modoEdicao = false;
    this.medicamentoEditando = null;

    this.nome = '';
    this.forma = 'comprimido';
    this.quantidadeInicial = null;
    this.quantidadePorDose = 1;
    this.gotasPorMl = 20;
    this.lembretesSelecionados = [];

    this.modalAberto = true;
  }

  editarMedicamento(medicamento: Medicamento) {
    this.modoEdicao = true;
    this.medicamentoEditando = medicamento;

    this.nome = medicamento.nome;
    this.forma = medicamento.forma;
    this.quantidadeInicial = medicamento.quantidadeInicial;
    this.quantidadePorDose = medicamento.quantidadePorDose;
    this.gotasPorMl = medicamento.gotasPorMl || 20;
    this.lembretesSelecionados = [...(medicamento.lembretesVinculados || [])];

    this.modalAberto = true;
  }

  fecharModal() {
    if (this.salvando) {
      return;
    }

    this.modalAberto = false;
  }

  toggleLembrete(lembreteId: number | undefined) {
    if (lembreteId === undefined) {
      return;
    }

    const index = this.lembretesSelecionados.indexOf(lembreteId);

    if (index === -1) {
      this.lembretesSelecionados = [...this.lembretesSelecionados, lembreteId];
    } else {
      this.lembretesSelecionados = this.lembretesSelecionados.filter(
        id => id !== lembreteId
      );
    }
  }

  lembreteSelecionado(lembreteId: number | undefined): boolean {
    if (lembreteId === undefined) {
      return false;
    }

    return this.lembretesSelecionados.includes(lembreteId);
  }

  rotuloLembrete(lembrete: Lembrete): string {
    const dias =
      lembrete.dias.length === 0
        ? 'Uma vez'
        : lembrete.dias.length === 7
        ? 'Todos os dias'
        : `${lembrete.dias.length}x por semana`;

    return `${lembrete.medicamento} — ${lembrete.horario} (${dias})`;
  }

  // =====================================================
  // HELPERS DE FORMA/UNIDADE, PARA O TEMPLATE
  // =====================================================

  rotuloForma(forma: FormaMedicamento): string {
    return this.medicamentosService.rotuloForma(forma);
  }

  rotuloCampoEstoque(): string {
    return this.medicamentosService.rotuloCampoEstoque(this.forma);
  }

  rotuloCampoDose(): string {
    return this.medicamentosService.rotuloCampoDose(this.forma);
  }

  unidade(medicamento: MedicamentoComEstoque): string {
    return this.medicamentosService.unidade(medicamento.forma, medicamento.estoqueAtual);
  }

  async salvarMedicamento() {
    if (this.salvando) {
      return;
    }

    if (!this.nome.trim()) {
      await this.toast('Informe o nome do medicamento.');
      return;
    }

    if (!this.quantidadeInicial || this.quantidadeInicial <= 0) {
      await this.toast('Informe a quantidade em estoque.');
      return;
    }

    if (!this.quantidadePorDose || this.quantidadePorDose <= 0) {
      await this.toast('Informe a quantidade tomada por dose.');
      return;
    }

    this.salvando = true;

    try {
      if (this.modoEdicao && this.medicamentoEditando) {

        const atualizado: Medicamento = {
          ...this.medicamentoEditando,
          nome: this.nome.trim(),
          forma: this.forma,
          quantidadeInicial: this.quantidadeInicial,
          quantidadePorDose: this.quantidadePorDose,
          gotasPorMl: this.forma === 'gotas' ? (this.gotasPorMl || 20) : undefined,
          lembretesVinculados: [...this.lembretesSelecionados]
        };

        this.medicamentosService.atualizar(atualizado);
        await this.toast('Medicamento atualizado!');

      } else {

        this.medicamentosService.adicionar({
          nome: this.nome.trim(),
          forma: this.forma,
          quantidadeInicial: this.quantidadeInicial,
          quantidadePorDose: this.quantidadePorDose,
          gotasPorMl: this.forma === 'gotas' ? (this.gotasPorMl || 20) : undefined,
          lembretesVinculados: [...this.lembretesSelecionados]
        });

        await this.toast('Medicamento cadastrado!');
      }

      await this.carregarTudo();
      this.modalAberto = false;

    } catch (erro) {
      console.error('Erro ao salvar medicamento:', erro);
      await this.toast('Não foi possível salvar o medicamento.');
    } finally {
      this.salvando = false;
    }
  }

  async excluirMedicamento() {
    if (!this.medicamentoEditando || this.medicamentoEditando.id === undefined) {
      return;
    }

    const confirmar = confirm(
      `Excluir o registro de "${this.medicamentoEditando.nome}"?`
    );

    if (!confirmar) {
      return;
    }

    try {
      this.medicamentosService.excluir(this.medicamentoEditando.id);
      await this.carregarTudo();

      this.modalAberto = false;
      await this.toast('Medicamento excluído.');

    } catch (erro) {
      console.error('Erro ao excluir medicamento:', erro);
      await this.toast('Não foi possível excluir o medicamento.');
    }
  }

  rotuloEstoque(medicamento: MedicamentoComEstoque): string {
    if (medicamento.status === 'esgotado') {
      return 'Esgotado';
    }

    return `${medicamento.estoqueAtual} ${this.unidade(medicamento)}`;
  }

  async verBula(nome: string) {
    const url = `https://consultas.anvisa.gov.br/#/bulario/q/?nomeProduto=${encodeURIComponent(nome.trim())}`;

    try {
      await Browser.open({ url });
    } catch (erro) {
      console.error('Erro ao abrir bula:', erro);
      await this.toast('Não foi possível abrir a bula.');
    }
  }
}