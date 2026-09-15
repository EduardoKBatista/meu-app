import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ViewWillEnter } from '@ionic/angular';
import { Browser } from '@capacitor/browser';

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
  ToastController
} from '@ionic/angular/standalone';

import { addIcons } from 'ionicons';
import {
  addOutline,
  closeOutline,
  trashOutline,
  medkitOutline
} from 'ionicons/icons';

import { Medicamento, StatusEstoque } from '../models/medicamento';
import { Lembrete } from '../models/lembrete';
import { MedicamentosService } from '../services/medicamentos.service';
import { LembretesService } from '../services/lembretes.service';

interface MedicamentoComEstoque extends Medicamento {
  estoqueAtual: number;
  status: StatusEstoque;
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
    IonCheckbox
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
  quantidadeInicial: number | null = null;
  comprimidosPorDose: number | null = 1;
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
      medkitOutline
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

    this.medicamentos = lista.map(medicamento => {
      const estoqueAtual = this.medicamentosService.calcularEstoqueAtual(
        medicamento,
        this.lembretes
      );

      const status = this.medicamentosService.statusEstoque(
        estoqueAtual,
        medicamento.quantidadeInicial
      );

      return { ...medicamento, estoqueAtual, status };
    });

    await this.medicamentosService.verificarAlertasEstoque(this.lembretes);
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
    this.quantidadeInicial = null;
    this.comprimidosPorDose = 1;
    this.lembretesSelecionados = [];

    this.modalAberto = true;
  }

  editarMedicamento(medicamento: Medicamento) {
    this.modoEdicao = true;
    this.medicamentoEditando = medicamento;

    this.nome = medicamento.nome;
    this.quantidadeInicial = medicamento.quantidadeInicial;
    this.comprimidosPorDose = medicamento.comprimidosPorDose;
    this.lembretesSelecionados = [...medicamento.lembretesVinculados];

    this.modalAberto = true;
  }

  fecharModal() {
    if (this.salvando) {
      return;
    }

    this.modalAberto = false;
  }

  toggleLembrete(lembreteId: number) {
    const index = this.lembretesSelecionados.indexOf(lembreteId);

    if (index === -1) {
      this.lembretesSelecionados.push(lembreteId);
    } else {
      this.lembretesSelecionados.splice(index, 1);
    }
  }

  lembreteSelecionado(lembreteId: number): boolean {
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

  async salvarMedicamento() {
    if (this.salvando) {
      return;
    }

    if (!this.nome.trim()) {
      await this.toast('Informe o nome do medicamento.');
      return;
    }

    if (!this.quantidadeInicial || this.quantidadeInicial <= 0) {
      await this.toast('Informe a quantidade de comprimidos em estoque.');
      return;
    }

    if (!this.comprimidosPorDose || this.comprimidosPorDose <= 0) {
      await this.toast('Informe quantos comprimidos são tomados por dose.');
      return;
    }

    this.salvando = true;

    try {
      if (this.modoEdicao && this.medicamentoEditando) {

        const atualizado: Medicamento = {
          ...this.medicamentoEditando,
          nome: this.nome.trim(),
          quantidadeInicial: this.quantidadeInicial,
          comprimidosPorDose: this.comprimidosPorDose,
          lembretesVinculados: [...this.lembretesSelecionados]
        };

        this.medicamentosService.atualizar(atualizado);
        await this.toast('Medicamento atualizado!');

      } else {

        this.medicamentosService.adicionar({
          nome: this.nome.trim(),
          quantidadeInicial: this.quantidadeInicial,
          comprimidosPorDose: this.comprimidosPorDose,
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

    return `${medicamento.estoqueAtual} comprimidos`;
  }

  async verBula(nome: string) {
  // remove informações de dosagem do nome (ex: "50mg") para uma busca mais ampla,
  // já que o Bulário busca pelo nome comercial, não pela concentração exata
  const nomeBusca = nome.trim();

  const url = `https://consultas.anvisa.gov.br/#/bulario/q/?nomeProduto=${encodeURIComponent(nomeBusca)}`;

  try {
    await Browser.open({ url });
  } catch (erro) {
    console.error('Erro ao abrir bula:', erro);
    await this.toast('Não foi possível abrir a bula.');
  }
}
}