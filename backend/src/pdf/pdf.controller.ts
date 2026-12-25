import { Controller, Get, HttpException, Logger, Param, ParseIntPipe, Query, Req, Res } from '@nestjs/common';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import { SENS } from '../commun/tri.js';
import type { Request, Response } from 'express';
import { AuditService } from '../audit/audit.service.js';
import { Permission, Utilisateur } from '../auth/decorateurs.js';
import type { UtilisateurConnecte } from '../auth/utilisateur-connecte.js';
import { JournalDto } from '../journal/journal.dto.js';
import { JournalService } from '../journal/journal.service.js';
import { OrdresService } from '../ordres/ordres.service.js';
import { UidPipe } from '../ordres/uid.pipe.js';
import { SituationColonnesDto } from '../situation/situation.dto.js';
import { PdfService, type OptionsPdf } from './pdf.service.js';

const DOCUMENTS = {
  'ordre-mission': { audit: 'ordre_mission', fichier: 'Ordre_mission' },
  'etat-sommes-dues': { audit: 'etat_sommes_dues', fichier: 'Etat_sommes_dues' },
} as const;

export class SituationPdfDto extends SituationColonnesDto {
  @IsOptional()
  @IsIn(['registre', 'agents', 'juridictions', 'mois'])
  onglet?: string;

  /** Tri des onglets de cumul (par agent, juridiction, mois) */
  @IsOptional()
  @IsIn(['libelle', 'missions', 'jours', 'net', 'regle', 'encours'])
  triCumul?: string;

  @IsOptional()
  @IsIn(SENS)
  sensCumul?: string;

  /** Nom de l'agent filtré, pour l'en-tête du PDF */
  @IsOptional()
  @IsString()
  @Length(1, 160)
  agentNom?: string;
}

/** Reconstruit une adresse de page à partir des seuls paramètres validés */
function versQuery(valeurs: object): string {
  const p = new URLSearchParams({ pdf: '1' });
  for (const [k, v] of Object.entries(valeurs)) {
    if (v !== undefined && v !== null && v !== '' && k !== 'page' && k !== 'taille') p.set(k, String(v));
  }
  return p.toString();
}

const echapper = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * PDF des documents officiels, de la situation et du journal.
 * Ouverts dans un nouvel onglet (lecteur PDF du navigateur : enregistrer, imprimer).
 */
@Controller('pdf')
export class PdfController {
  private readonly logger = new Logger(PdfController.name);

  constructor(
    private readonly pdf: PdfService,
    private readonly ordres: OrdresService,
    private readonly evenements: JournalService,
    private readonly audit: AuditService,
  ) {}

  @Get('ordres/:uid/:document')
  @Permission('ordres.imprimer')
  async ordre(
    @Utilisateur() u: UtilisateurConnecte,
    @Param('uid', UidPipe) uid: string,
    @Param('document') document: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.envoyer(res, async () => {
      const doc = DOCUMENTS[document as keyof typeof DOCUMENTS];
      if (!doc) throw new HttpException('Document inconnu.', 404);
      // Vérifie le périmètre et refuse les brouillons ; trace l'impression dans le journal
      await this.ordres.journaliserImpression(u, uid, doc.audit, req);
      const o = await this.ordres.detail(u, uid);
      return {
        fichier: `${doc.fichier}_${(o.numero ?? uid).replace(/[^\w-]/g, '-')}.pdf`,
        contenu: await this.pdf.generer(`/ordres/${uid}/imprimer/${document}?pdf=1`, req.headers.cookie),
      };
    });
  }

  @Get('situation')
  @Permission('situation.voir')
  async situation(@Utilisateur() u: UtilisateurConnecte, @Query() f: SituationPdfDto, @Req() req: Request, @Res() res: Response) {
    await this.envoyer(res, async () => {
      const contenu = await this.pdf.generer(`/situation?${versQuery(f)}`, req.headers.cookie, { paysage: true });
      await this.audit.journaliser({ action: 'situation.imprimer', utilisateurId: u.id, entite: 'situation', details: { filtres: f }, req });
      return { fichier: `Situation_indemnites_${f.annee ?? 'toutes'}.pdf`, contenu };
    });
  }

  @Get('journal')
  @Permission('journal.voir')
  async journal(@Utilisateur() u: UtilisateurConnecte, @Query() f: JournalDto, @Req() req: Request, @Res() res: Response) {
    await this.envoyer(res, async () => {
      const contenu = await this.pdf.generer(`/journal?${versQuery(f)}`, req.headers.cookie, { paysage: true, sansBalises: true });
      await this.audit.journaliser({ action: 'journal.imprimer', utilisateurId: u.id, entite: 'journal', details: { filtres: f }, req });
      return { fichier: `Journal_audit_${new Date().toISOString().slice(0, 10)}.pdf`, contenu };
    });
  }

  /** Fiche d'un seul événement du journal, avec tous ses détails */
  @Get('journal/:id')
  @Permission('journal.voir')
  async evenement(@Utilisateur() u: UtilisateurConnecte, @Param('id', ParseIntPipe) id: number, @Req() req: Request, @Res() res: Response) {
    await this.envoyer(res, async () => {
      await this.evenements.entree(id); // 404 avant tout rendu
      const contenu = await this.pdf.generer(`/journal/${id}/imprimer?pdf=1`, req.headers.cookie);
      await this.audit.journaliser({ action: 'journal.imprimer', utilisateurId: u.id, entite: 'journal', details: { evenement: id }, req });
      return { fichier: `Journal_audit_evenement_${id}.pdf`, contenu };
    });
  }

  /**
   * Envoie le PDF « inline » (affiché par le navigateur). Comme il s'ouvre dans un nouvel onglet,
   * une erreur est affichée en page lisible plutôt qu'en JSON.
   */
  private async envoyer(res: Response, produire: () => Promise<{ fichier: string; contenu: Buffer }>) {
    try {
      const { fichier, contenu } = await produire();
      // Les règles de sécurité des pages (CSP « object-src 'none' », X-Download-Options) empêchent
      // la visionneuse PDF du navigateur de s'ouvrir : le fichier serait téléchargé au lieu d'être affiché.
      // Elles ne servent à rien pour un PDF : on les retire de cette seule réponse.
      res.removeHeader('Content-Security-Policy');
      res.removeHeader('X-Download-Options');
      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${fichier}"`,
        'Cache-Control': 'no-store',
      });
      res.send(contenu);
    } catch (e) {
      const statut = e instanceof HttpException ? e.getStatus() : 500;
      const message = e instanceof HttpException ? String((e.getResponse() as { message?: unknown }).message ?? e.message) : 'Erreur lors de la génération du PDF.';
      if (statut >= 500) this.logger.error('Génération PDF', e as Error);
      res.status(statut).type('html').send(
        `<!doctype html><html lang="fr"><meta charset="utf-8"><title>PDF indisponible</title>` +
          `<body style="font-family:system-ui,sans-serif;background:#f4f6f5;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0">` +
          `<div style="max-width:460px;background:#fff;border-top:4px solid #0b4f3c;border-radius:10px;padding:28px;margin:16px">` +
          `<h1 style="font-size:18px;margin:0 0 8px">PDF indisponible</h1><p style="color:#475569;margin:0">${echapper(message)}</p></div></body></html>`,
      );
    }
  }
}
