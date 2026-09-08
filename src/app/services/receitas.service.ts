import { Injectable } from '@angular/core';
import { Camera, CameraResultType, CameraSource, Photo } from '@capacitor/camera';
import { Filesystem, Directory } from '@capacitor/filesystem';

import { Receita, TipoReceita } from '../models/receita';

@Injectable({
  providedIn: 'root'
})
export class ReceitasService {

  private readonly chave = 'receitas';

  // =====================================================
  // PRAZOS DE VALIDADE POR TIPO
  // =====================================================

  private diasValidadePorTipo(tipo: TipoReceita): number {
    switch (tipo) {
      case 'antibiotico':
        return 10;
      case 'psicotropico':
        return 30;
      case 'farmacia_popular':
        return 180;
      default:
        return 0;
    }
  }

  calcularDataValidade(dataCriacao: Date, tipo: TipoReceita): Date {
    const dias = this.diasValidadePorTipo(tipo);
    const data = new Date(dataCriacao);
    data.setDate(data.getDate() + dias);
    return data;
  }

  // =====================================================
  // CÂMERA
  // =====================================================

  async tirarFoto(): Promise<Photo> {
    return Camera.getPhoto({
      quality: 80,
      allowEditing: false,
      resultType: CameraResultType.Uri,
      source: CameraSource.Camera
    });
  }

  // =====================================================
  // ARMAZENAMENTO DA FOTO (arquivo permanente)
  // =====================================================

  private async salvarFoto(photo: Photo): Promise<string> {
    const base64Data = await this.converterParaBase64(photo);
    const nomeArquivo = `receita_${Date.now()}.jpeg`;

    await Filesystem.writeFile({
      path: nomeArquivo,
      data: base64Data,
      directory: Directory.Data
    });

    return nomeArquivo;
  }

  private async converterParaBase64(photo: Photo): Promise<string> {
    const response = await fetch(photo.webPath!);
    const blob = await response.blob();

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const base64String = reader.result as string;
        resolve(base64String.split(',')[1]);
      };
      reader.readAsDataURL(blob);
    });
  }

  async obterCaminhoFoto(nomeArquivo: string): Promise<string> {
    try {
      const arquivo = await Filesystem.readFile({
        path: nomeArquivo,
        directory: Directory.Data
      });

      return `data:image/jpeg;base64,${arquivo.data}`;

    } catch (erro) {
      console.error('Erro ao carregar foto:', erro);
      return '';
    }
  }

  private async excluirArquivoFoto(nomeArquivo: string) {
    try {
      await Filesystem.deleteFile({
        path: nomeArquivo,
        directory: Directory.Data
      });
    } catch (erro) {
      console.warn('Não foi possível excluir o arquivo da foto:', erro);
    }
  }

  // =====================================================
  // LOCAL STORAGE (metadados)
  // =====================================================

  listar(): Receita[] {
    const dados = localStorage.getItem(this.chave);

    if (!dados) {
      return [];
    }

    try {
      return JSON.parse(dados);
    } catch (erro) {
      console.error('Erro ao ler receitas:', erro);
      return [];
    }
  }

  private salvarLista(receitas: Receita[]) {
    // Nunca persiste o fotoWebPath (base64), só o nome do arquivo.
    const paraSalvar = receitas.map(r => ({
      id: r.id,
      nome: r.nome,
      tipo: r.tipo,
      dataCriacao: r.dataCriacao,
      dataValidade: r.dataValidade,
      fotoNomeArquivo: r.fotoNomeArquivo
    }));

    localStorage.setItem(this.chave, JSON.stringify(paraSalvar));
  }

  // =====================================================
  // ADICIONAR
  // =====================================================

  async adicionar(nome: string, tipo: TipoReceita, photo: Photo): Promise<void> {
    const nomeArquivo = await this.salvarFoto(photo);

    const dataCriacao = new Date();
    const dataValidade = this.calcularDataValidade(dataCriacao, tipo);

    const nova: Receita = {
      id: Date.now(), // aqui não vai para nenhum plugin nativo, só é chave local — sem problema
      nome,
      tipo,
      dataCriacao: dataCriacao.toISOString(),
      dataValidade: dataValidade.toISOString(),
      fotoNomeArquivo: nomeArquivo
    };

    const receitas = this.listar();
    receitas.push(nova);
    this.salvarLista(receitas);
  }

  // =====================================================
  // EXCLUIR
  // =====================================================

  async excluir(id: number) {
    const receitas = this.listar();
    const receita = receitas.find(r => r.id === id);

    if (receita) {
      await this.excluirArquivoFoto(receita.fotoNomeArquivo);
    }

    this.salvarLista(receitas.filter(r => r.id !== id));
  }

  // =====================================================
  // STATUS DE VALIDADE
  // =====================================================

  estaVencida(receita: Receita): boolean {
    return new Date(receita.dataValidade).getTime() < Date.now();
  }

  diasRestantes(receita: Receita): number {
    const diff = new Date(receita.dataValidade).getTime() - Date.now();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  }
}