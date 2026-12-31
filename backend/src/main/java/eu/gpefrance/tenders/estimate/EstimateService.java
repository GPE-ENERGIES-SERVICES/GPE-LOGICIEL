package eu.gpefrance.tenders.estimate;

import java.math.BigDecimal;
import java.time.Clock;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import eu.gpefrance.tenders.estimate.EstimateEvent.Kind;
import eu.gpefrance.tenders.supplier.SupplierCatalog;
import eu.gpefrance.tenders.supplier.SupplierCatalog.Offer;
import eu.gpefrance.tenders.tender.Tender;
import eu.gpefrance.tenders.tender.TenderNotFoundException;
import eu.gpefrance.tenders.tender.TenderRepository;

/**
 * The estimates of the tenders, entered by the users. Every change locks the
 * estimate, then computes again all its figures before it is saved: the
 * totals always come from the items as they are. Only a draft may change; a
 * validated estimate is frozen, and changed through a new version, a copy.
 * Every user reads, changes and validates the estimates, like the tenders.
 * <p>
 * A cost picked from a rate of GPE or from an offer of a supplier is copied,
 * once: a later change of the rate or of the price changes no estimate,
 * unless a user asks to copy the rates again in a draft.
 */
@Service
public class EstimateService {

	private static final Logger log = LoggerFactory.getLogger(EstimateService.class);

	private final EstimateRepository estimates;

	private final EstimateEventRepository events;

	private final TenderRepository tenders;

	private final PricingSettingsRepository settings;

	private final PricingRateRepository rates;

	private final SupplierCatalog catalog;

	private final Clock clock;

	public EstimateService(EstimateRepository estimates, EstimateEventRepository events, TenderRepository tenders,
			PricingSettingsRepository settings, PricingRateRepository rates, SupplierCatalog catalog, Clock clock) {
		this.estimates = estimates;
		this.events = events;
		this.tenders = tenders;
		this.settings = settings;
		this.rates = rates;
		this.catalog = catalog;
		this.clock = clock;
	}

	/** An estimate of any tender, for the list of all estimates. */
	public record Listed(Long tenderId, String tenderTitle, EstimateResponse.Summary estimate) {
	}

	/** The estimates of every tender, the last changed first. */
	@Transactional(readOnly = true)
	public List<Listed> recent(int limit) {
		List<Estimate> found = estimates.findAll(org.springframework.data.domain.PageRequest.of(0, limit,
				org.springframework.data.domain.Sort.by("updatedAt").descending().and(
						org.springframework.data.domain.Sort.by("id").descending())))
			.getContent();
		Map<Long, String> titles = new java.util.HashMap<>();
		tenders.findAllById(found.stream().map(Estimate::getTenderId).distinct().toList())
			.forEach(tender -> titles.put(tender.getId(), tender.getTitle()));
		return found.stream()
			.map(estimate -> new Listed(estimate.getTenderId(), titles.get(estimate.getTenderId()),
					EstimateResponse.Summary.from(estimate)))
			.toList();
	}

	@Transactional(readOnly = true)
	public List<EstimateResponse.Summary> ofTender(Long tenderId) {
		if (!tenders.existsById(tenderId)) {
			throw new TenderNotFoundException(tenderId);
		}
		return estimates.findByTender(tenderId).stream().map(EstimateResponse.Summary::from).toList();
	}

	@Transactional(readOnly = true)
	public EstimateResponse get(Long id) {
		return EstimateResponse.from(found(id));
	}

	@Transactional(readOnly = true)
	public List<EstimateEvent.Response> events(Long id) {
		found(id);
		return events.findByEstimateIdOrderByIdDesc(id).stream().map(EstimateEvent::response).toList();
	}

	/**
	 * A new draft, version after the last one of the tender or lot, with the
	 * VAT rate and the coefficients of the settings of GPE unless given.
	 */
	@Transactional
	public EstimateResponse create(Long tenderId, EstimateRequest request, String user) {
		Tender tender = tenders.findById(tenderId).orElseThrow(() -> new TenderNotFoundException(tenderId));
		if (tender.getMergedIntoId() != null) {
			throw EstimateRuleException.invalid("Ce marché a été fusionné avec le marché " + tender.getMergedIntoId()
					+ " : chiffrez celui-ci.");
		}
		String lotNumber = ItemRequest.clean(request.lotNumber());
		if (lotNumber != null && tender.getLots().stream().noneMatch(lot -> lotNumber.equals(lot.getNumber()))) {
			throw EstimateRuleException.invalid("Ce lot n'appartient pas au marché.");
		}
		ensureNoDraft(tenderId, lotNumber);
		PricingSettings defaults = settings.current();
		Map<ComponentType, java.math.BigDecimal> coefficients = new EnumMap<>(ComponentType.class);
		coefficients.putAll(defaults.getCoefficients());
		coefficients.putAll(request.coefficientsOrEmpty());
		Estimate estimate = new Estimate(tenderId, lotNumber, estimates.lastVersion(tenderId, lotNumber) + 1,
				ItemRequest.clean(request.label()),
				request.vatRate() == null ? defaults.getVatRate() : request.vatRate(), coefficients, user,
				clock.instant());
		estimate.recalculate();
		estimate = saveNew(estimate);
		record(estimate, Kind.CREATED, null, user);
		log.info("Estimate {} (tender {}, lot {}, version {}) created by {}", estimate.getId(), tenderId, lotNumber,
				estimate.getVersion(), user);
		return EstimateResponse.from(estimate);
	}

	/**
	 * A new draft copied from a version, with its items and costs as they
	 * were; the version copied stays as it is.
	 */
	@Transactional
	public EstimateResponse newVersion(Long id, String user) {
		Estimate source = found(id);
		ensureNoDraft(source.getTenderId(), source.getLotNumber());
		Estimate copy = saveNew(source.copy(estimates.lastVersion(source.getTenderId(), source.getLotNumber()) + 1,
				user, clock.instant()));
		record(copy, Kind.NEW_VERSION, "Copie de la version " + source.getVersion(), user);
		log.info("Estimate {} copied from {} by {}", copy.getId(), id, user);
		return EstimateResponse.from(copy);
	}

	/**
	 * Freezes a draft once nothing is missing: every item has its amount, every
	 * cost its value, and no item is left to check. The validated version
	 * before it, if any, is superseded.
	 */
	@Transactional
	public EstimateResponse validate(Long id, String user) {
		Estimate estimate = draft(id);
		List<EstimateItem> items = estimate.getItems();
		if (items.isEmpty()) {
			throw EstimateRuleException.invalid("Un chiffrage sans poste ne peut pas être validé.");
		}
		if (estimate.getIncompleteItems() > 0) {
			throw EstimateRuleException.invalid(estimate.getIncompleteItems()
					+ " poste(s) sans montant (coût, prix ou quantité manquant) : complétez-les avant de valider.");
		}
		long withoutCost = items.stream()
			.flatMap(item -> item.getComponents().stream())
			.filter(component -> component.getUnitCost() == null)
			.count();
		if (withoutCost > 0) {
			throw EstimateRuleException.invalid(withoutCost + " composante(s) sans coût : complétez-les avant de valider.");
		}
		long toCheck = items.stream().filter(EstimateItem::isToCheck).count();
		if (toCheck > 0) {
			throw EstimateRuleException.invalid(toCheck + " poste(s) importé(s) restent à vérifier.");
		}
		for (Estimate previous : estimates.otherValidated(estimate.getTenderId(), estimate.getLotNumber(), id)) {
			previous.supersede();
			record(previous, Kind.SUPERSEDED, "Remplacée par la version " + estimate.getVersion(), user);
		}
		estimate.validate(user, clock.instant());
		record(estimate, Kind.VALIDATED, null, user);
		log.info("Estimate {} validated by {}", id, user);
		return EstimateResponse.from(estimates.saveAndFlush(estimate));
	}

	@Transactional
	public EstimateResponse update(Long id, EstimateRequest request, String user) {
		return change(id, user, estimate -> estimate.change(ItemRequest.clean(request.label()),
				request.vatRate() == null ? estimate.getVatRate() : request.vatRate(), request.coefficientsOrEmpty(),
				user, clock.instant()));
	}

	/** The prices were checked against the technical choices as they are now. */
	@Transactional
	public EstimateResponse technicalSeen(Long id, String user) {
		return change(id, user, estimate -> estimate.technicalSeen(clock.instant()));
	}

	/** The families whose coefficient a margin revision changes. */
	public enum MarginTarget {

		SUPPLIES, LABOR, BOTH

	}

	/**
	 * Brings the margin of the detailed items to a target by changing the
	 * coefficient of the families chosen: it becomes that of the estimate, and
	 * the coefficients of their costs give way to it. A net margin is the gross
	 * margin less the fees on the sale price (agency, overheads, service).
	 * @param margin the margin wanted, 0.223 for 22.3 %
	 */
	@Transactional
	public EstimateResponse reviseMargin(Long id, MarginTarget target, BigDecimal margin, boolean net, String user) {
		BigDecimal gross = net ? margin.add(fixedChargeRate(found(id))) : margin;
		boolean supplies = target != MarginTarget.LABOR;
		boolean labor = target != MarginTarget.SUPPLIES;
		BigDecimal[] coefficient = new BigDecimal[1];
		EstimateResponse response = change(id, user, estimate -> {
			try {
				coefficient[0] = EstimateCalculator.coefficientForMargin(
						estimate.getItems().stream().map(EstimateItem::line).toList(), estimate.getCoefficients(), gross,
						supplies, labor, estimate.getSiteCostsHt());
			}
			catch (IllegalArgumentException ex) {
				throw EstimateRuleException.invalid(ex.getMessage());
			}
			java.util.Map<ComponentType, BigDecimal> coefficients = new java.util.EnumMap<>(ComponentType.class);
			for (ComponentType type : ComponentType.values()) {
				if (type == ComponentType.LABOR ? labor : supplies) {
					coefficients.put(type, coefficient[0]);
				}
			}
			estimate.getItems()
				.stream()
				.flatMap(item -> item.getComponents().stream())
				.filter(component -> component.getType() == ComponentType.LABOR ? labor : supplies)
				.forEach(component -> component.setCoefficient(null));
			estimate.change(estimate.getLabel(), estimate.getVatRate(), coefficients, user, clock.instant());
		});
		record(found(id), Kind.MARGIN_REVISED, "Marge " + (net ? "nette" : "brute") + " visée "
				+ margin.movePointRight(2).stripTrailingZeros().toPlainString() + " % : coefficient "
				+ coefficient[0].stripTrailingZeros().toPlainString() + " ("
				+ (target == MarginTarget.BOTH ? "matériel et M.O." : target == MarginTarget.LABOR ? "M.O." : "matériel")
				+ ")", user);
		return response;
	}

	/** How hard the prices are: the coefficients of the settings, lowered, as they are, raised, or moved by hand. */
	public enum PriceStance {

		AGGRESSIVE("agressif"), NORMAL("normal"), CAUTIOUS("prudent"), CUSTOM("à la main");

		final String label;

		PriceStance(String label) {
			this.label = label;
		}

	}

	/**
	 * The estimate at a level of prices.
	 * @param rate the change against the normal level, -0.10 for 10 % below; null when the coefficients set by hand
	 * do not all move alike
	 * @param marginRate gross margin on the detailed items and the site costs, null without detailed item
	 * @param belowMinimum its margin is under the minimum of the settings
	 * @param current the draft is at this level
	 */
	public record Stance(PriceStance level, BigDecimal rate, BigDecimal totalHt, BigDecimal marginRate,
			boolean belowMinimum, boolean current) {
	}

	/**
	 * The estimate at the three levels of prices, side by side, then as it was
	 * set by hand when it is at none of them. Only the
	 * coefficients of the estimate move: a price typed, or the coefficient typed
	 * on a cost, stays as it is.
	 */
	@Transactional(readOnly = true)
	public List<Stance> stances(Long id) {
		Estimate estimate = found(id);
		List<Stance> levels = new java.util.ArrayList<>();
		for (PriceStance level : List.of(PriceStance.AGGRESSIVE, PriceStance.NORMAL, PriceStance.CAUTIOUS)) {
			levels.add(stance(estimate, level, rate(level), coefficients(rate(level))));
		}
		if (levels.stream().noneMatch(Stance::current)) {
			levels.add(stance(estimate, PriceStance.CUSTOM, customRate(estimate), estimate.getCoefficients()));
		}
		return levels;
	}

	/** The change against the normal level of coefficients set by hand, null when they do not all move alike. */
	private BigDecimal customRate(Estimate estimate) {
		BigDecimal normal = settings.current().getCoefficients().getOrDefault(ComponentType.SUPPLY, BigDecimal.ONE);
		BigDecimal rate = estimate.getCoefficients().getOrDefault(ComponentType.SUPPLY, BigDecimal.ONE)
			.divide(normal, 3, java.math.RoundingMode.HALF_UP)
			.subtract(BigDecimal.ONE);
		return same(estimate.getCoefficients(), coefficients(rate)) ? rate : null;
	}

	private static boolean same(Map<ComponentType, BigDecimal> some, Map<ComponentType, BigDecimal> others) {
		return java.util.Arrays.stream(ComponentType.values())
			.allMatch(type -> some.getOrDefault(type, BigDecimal.ONE)
				.compareTo(others.getOrDefault(type, BigDecimal.ONE)) == 0);
	}

	private Stance stance(Estimate estimate, PriceStance level, BigDecimal rate,
			Map<ComponentType, BigDecimal> coefficients) {
		PricingSettings defaults = settings.current();
		List<EstimateCalculator.Line> lines = estimate.getItems().stream().map(EstimateItem::line).toList();
		EstimateCalculator.Result result = EstimateCalculator.compute(lines, coefficients, estimate.getVatRate(),
				estimate.extraCosts(ExtraCost.Kind.SITE));
		BigDecimal cost = result.siteCostsHt();
		BigDecimal sale = result.siteCostsHt();
		for (int i = 0; i < lines.size(); i++) {
			EstimateCalculator.LineResult line = result.lines().get(i);
			if (!lines.get(i).option() && lines.get(i).mode() == PriceMode.COMPOSED && line.amount() != null) {
				cost = cost.add(line.unitCost().multiply(lines.get(i).quantity()));
				sale = sale.add(line.amount());
			}
		}
		BigDecimal margin = sale.compareTo(result.siteCostsHt()) <= 0 ? null
				: sale.subtract(cost).divide(sale, 4, java.math.RoundingMode.HALF_UP);
		return new Stance(level, rate, result.totalHt(), margin,
				margin != null && margin.compareTo(defaults.getMinMarginRate()) < 0,
				same(estimate.getCoefficients(), coefficients));
	}

	private BigDecimal rate(PriceStance level) {
		return switch (level) {
			case AGGRESSIVE -> settings.current().getAggressiveRate();
			case NORMAL, CUSTOM -> BigDecimal.ZERO;
			case CAUTIOUS -> settings.current().getCautiousRate();
		};
	}

	private Map<ComponentType, BigDecimal> coefficients(BigDecimal rate) {
		Map<ComponentType, BigDecimal> coefficients = new EnumMap<>(ComponentType.class);
		for (ComponentType type : ComponentType.values()) {
			coefficients.put(type, settings.current().getCoefficients().getOrDefault(type, BigDecimal.ONE)
				.multiply(BigDecimal.ONE.add(rate))
				.setScale(4, java.math.RoundingMode.HALF_UP));
		}
		return coefficients;
	}

	/**
	 * Puts a draft at a level of prices; the aggressive one is refused under the
	 * minimum margin, never a change chosen by hand.
	 * @param chosen the change against the normal level, for CUSTOM only
	 */
	@Transactional
	public EstimateResponse applyStance(Long id, PriceStance level, BigDecimal chosen, String user) {
		if (level == PriceStance.CUSTOM && chosen == null) {
			throw EstimateRuleException.invalid("Indiquez l'écart avec le prix normal.");
		}
		BigDecimal rate = level == PriceStance.CUSTOM ? chosen : rate(level);
		Stance wanted = stance(draft(id), level, rate, coefficients(rate));
		if (level == PriceStance.AGGRESSIVE && wanted.belowMinimum()) {
			throw EstimateRuleException.invalid("À ce niveau la marge serait de " + percent(wanted.marginRate())
					+ " %, sous le minimum de " + percent(settings.current().getMinMarginRate())
					+ " % fixé dans les paramètres du chiffrage.");
		}
		EstimateResponse response = change(id, user, estimate -> estimate.change(estimate.getLabel(),
				estimate.getVatRate(), coefficients(rate), user, clock.instant()));
		record(found(id), Kind.MARGIN_REVISED, "Prix au niveau " + level.label
				+ (level == PriceStance.CUSTOM ? " : " + (rate.signum() > 0 ? "+" : "") + percent(rate) + " %" : ""), user);
		return response;
	}

	private static String percent(BigDecimal rate) {
		return rate.movePointRight(2).setScale(1, java.math.RoundingMode.HALF_UP).toPlainString().replace('.', ',');
	}

	/**
	 * The fixed charges of the estimate as a share of the sale the margin is read
	 * on (detailed items and site costs); an amount is taken on the sale of now.
	 * Each estimate has its own: none comes from the settings.
	 */
	BigDecimal fixedChargeRate(Estimate estimate) {
		EstimateResponse.Breakdown breakdown = EstimateResponse.Breakdown.of(estimate);
		BigDecimal sale = breakdown.supplySale().add(breakdown.laborSale()).add(estimate.getSiteCostsHt());
		BigDecimal rate = BigDecimal.ZERO;
		for (ExtraCost charge : estimate.extraCosts(ExtraCost.Kind.FIXED)) {
			if (charge.getMode() == ExtraCost.Mode.PERCENT) {
				rate = rate.add(charge.getAmount());
			}
			else if (sale.signum() > 0) {
				rate = rate.add(charge.getAmount().divide(sale, 10, java.math.RoundingMode.HALF_UP));
			}
		}
		return rate;
	}

	/** The site costs (spread over the prices) and the fixed charges of a draft, replaced as a whole. */
	@Transactional
	public EstimateResponse saveExtraCosts(Long id, List<EstimateController.ExtraLine> siteCosts,
			List<EstimateController.ExtraLine> fixedCharges, String user) {
		for (EstimateController.ExtraLine line : concat(siteCosts, fixedCharges)) {
			if (line.mode() == ExtraCost.Mode.PERCENT && line.amount().compareTo(BigDecimal.ONE) > 0) {
				throw EstimateRuleException.invalid("Un pourcentage ne peut pas dépasser 100 % (« " + line.label() + " »).");
			}
		}
		List<ExtraCost> costs = new java.util.ArrayList<>();
		siteCosts.forEach(line -> costs.add(extra(ExtraCost.Kind.SITE, line)));
		fixedCharges.forEach(line -> costs.add(extra(ExtraCost.Kind.FIXED, line)));
		EstimateResponse response = change(id, user, estimate -> estimate.replaceExtraCosts(costs));
		record(found(id), Kind.EXTRA_COSTS_CHANGED, "Frais chantier " + response.siteCostsHt().toPlainString() + " € HT, "
				+ fixedCharges.size() + " charge(s) fixe(s) propre(s) au chiffrage", user);
		return response;
	}

	private static ExtraCost extra(ExtraCost.Kind kind, EstimateController.ExtraLine line) {
		String code = line.code() == null || line.code().isBlank() ? null : line.code().strip();
		return new ExtraCost(kind, code, line.label().strip(), line.mode(), line.amount());
	}

	private static <T> List<T> concat(List<T> first, List<T> second) {
		return java.util.stream.Stream.concat(first.stream(), second.stream()).toList();
	}

	/** Deletes a draft, with its items. */
	@Transactional
	public void delete(Long id, String user) {
		Estimate estimate = draft(id);
		estimates.delete(estimate);
		log.info("Estimate {} deleted by {}", id, user);
	}

	/** Copies again, in a draft, the current cost of each rate its costs come from. */
	@Transactional
	public EstimateResponse copyRatesAgain(Long id, String user) {
		int[] copied = { 0 };
		EstimateResponse response = change(id, user, estimate -> estimate.getItems()
			.stream()
			.flatMap(item -> item.getComponents().stream())
			.filter(component -> component.getRateCode() != null)
			.forEach(component -> rates.findByCode(component.getRateCode()).ifPresent(rate -> {
				if (component.getUnitCost() == null || component.getUnitCost().compareTo(rate.getCost()) != 0) {
					component.setUnitCost(rate.getCost());
					copied[0]++;
				}
			})));
		record(found(id), Kind.RATES_COPIED, copied[0] + " coût(s) recopié(s) depuis les taux actuels", user);
		return response;
	}

	/**
	 * Copies again, in a draft, the prices read from the suppliers for its
	 * offers. A price only imported from a file is left out: it was not asked.
	 */
	@Transactional
	public EstimateResponse copySupplierPrices(Long id, String user) {
		int[] copied = { 0 };
		EstimateResponse response = change(id, user, estimate -> estimate.getItems()
			.stream()
			.flatMap(item -> item.getComponents().stream())
			.filter(component -> component.getOfferId() != null)
			.forEach(component -> catalog.find(component.getOfferId())
				.filter(offer -> !"IMPORT".equals(offer.priceSource()))
				.ifPresent(offer -> {
					if (component.getUnitCost() == null || component.getUnitCost().compareTo(offer.unitCost()) != 0) {
						component.setUnitCost(offer.unitCost());
						copied[0]++;
					}
					component.setCostDate(costDate(offer));
				})));
		record(found(id), Kind.SUPPLIER_PRICES_COPIED, copied[0] + " coût(s) modifié(s) d'après les prix des fournisseurs",
				user);
		log.info("{} costs of estimate {} copied from supplier prices by {}", copied[0], id, user);
		return response;
	}

	@Transactional
	public EstimateResponse addItem(Long estimateId, ItemRequest request, String user) {
		request.check();
		return change(estimateId, user, estimate -> estimate.add(new EstimateItem(request)));
	}

	/**
	 * Several lines at once (pasted from a spreadsheet): those with an id are
	 * changed, the others added at the end; the estimate is computed once.
	 */
	@Transactional
	public EstimateResponse saveItems(Long estimateId, List<EstimateController.ItemRow> rows, String user) {
		rows.forEach(row -> row.item().check());
		return change(estimateId, user, estimate -> {
			long added = rows.stream().filter(row -> row.id() == null).count();
			if (estimate.getItems().size() + added > EstimateImportService.MAX_ITEMS) {
				throw EstimateRuleException.invalid("Un chiffrage compte au plus " + EstimateImportService.MAX_ITEMS
						+ " postes.");
			}
			for (EstimateController.ItemRow row : rows) {
				if (row.id() == null) {
					estimate.add(new EstimateItem(row.item()));
				}
				else {
					item(estimate, row.id()).change(row.item());
				}
			}
		});
	}

	@Transactional
	public EstimateResponse updateItem(Long itemId, ItemRequest request, String user) {
		request.check();
		return change(estimateOfItem(itemId), user, estimate -> item(estimate, itemId).change(request));
	}

	/** The technical solution of an item, written by a user: its validation is taken back. */
	@Transactional
	public EstimateResponse writeTechnical(Long itemId, TechnicalSolution.Request request, String user) {
		return change(estimateOfItem(itemId), user, estimate -> item(estimate, itemId).writeTechnical(request));
	}

	/** The solution of an item validated by a user: the AI no longer changes it. */
	@Transactional
	public EstimateResponse validateTechnical(Long itemId, String user) {
		return change(estimateOfItem(itemId), user, estimate -> {
			EstimateItem item = item(estimate, itemId);
			if (item.technical().type() == null) {
				throw EstimateRuleException.invalid("Décrivez d'abord la solution retenue pour ce poste.");
			}
			item.validateTechnical(user, clock.instant());
		});
	}

	@Transactional
	public EstimateResponse deleteItem(Long itemId, String user) {
		return change(estimateOfItem(itemId), user, estimate -> estimate.remove(item(estimate, itemId)));
	}

	@Transactional
	public EstimateResponse reorder(Long estimateId, List<Long> itemIds, String user) {
		return change(estimateId, user, estimate -> estimate.reorder(itemIds));
	}

	@Transactional
	public EstimateResponse addComponent(Long itemId, ComponentRequest request, String user) {
		ComponentRequest resolved = resolve(request, null);
		return change(estimateOfItem(itemId), user,
				estimate -> item(estimate, itemId).add(new EstimateComponent(resolved)));
	}

	@Transactional
	public EstimateResponse updateComponent(Long componentId, ComponentRequest request, String user) {
		return change(estimateOfComponent(componentId), user, estimate -> {
			EstimateComponent component = component(estimate, componentId);
			component.change(resolve(request, component));
		});
	}

	@Transactional
	public EstimateResponse deleteComponent(Long componentId, String user) {
		return change(estimateOfComponent(componentId), user, estimate -> {
			EstimateComponent component = component(estimate, componentId);
			component.getItem().remove(component);
		});
	}

	/**
	 * Applies a change to a draft, locked, then computes it again.
	 */
	EstimateResponse change(Long estimateId, String user, Consumer<Estimate> change) {
		Estimate estimate = draft(estimateId);
		change.accept(estimate);
		estimate.touched(user, clock.instant());
		estimate.recalculate();
		return EstimateResponse.from(estimates.saveAndFlush(estimate));
	}

	void record(Estimate estimate, Kind kind, String detail, String user) {
		events.save(new EstimateEvent(estimate.getId(), kind, detail, user, clock.instant()));
	}

	Estimate found(Long id) {
		return estimates.findById(id).orElseThrow(EstimateService::notFound);
	}

	EstimateItem item(Long itemId) {
		return item(found(estimateOfItem(itemId)), itemId);
	}

	/**
	 * The cost to save: copied from the rate or the offer picked, when it is
	 * new or another one; as sent otherwise.
	 */
	private ComponentRequest resolve(ComponentRequest request, EstimateComponent previous) {
		if (request.offerId() != null && (previous == null || !request.offerId().equals(previous.getOfferId()))) {
			Offer offer = catalog.find(request.offerId())
				.orElseThrow(() -> EstimateRuleException.invalid("Offre fournisseur introuvable."));
			return request.withOffer(offer.id(), offer.supplierName(), offer.supplierRef(), offer.manufacturerRef(),
					offer.purchaseUnit(), offer.unitCost(), costDate(offer));
		}
		String code = ItemRequest.clean(request.rateCode());
		if (code != null && (previous == null || !code.equalsIgnoreCase(previous.getRateCode()))) {
			PricingRate rate = rates.findByCode(code.toUpperCase())
				.filter(PricingRate::isActive)
				.orElseThrow(() -> EstimateRuleException.invalid("Taux « " + code + " » introuvable ou inactif."));
			return request.withRate(rate);
		}
		return request;
	}

	private java.time.LocalDate costDate(Offer offer) {
		return offer.validFrom() != null ? offer.validFrom() : offer.importedAt().atZone(clock.getZone()).toLocalDate();
	}

	private void ensureNoDraft(Long tenderId, String lotNumber) {
		if (estimates.hasDraft(tenderId, lotNumber)) {
			throw EstimateRuleException.conflict("Un chiffrage en cours existe déjà pour ce marché ou ce lot.");
		}
	}

	private Estimate saveNew(Estimate estimate) {
		try {
			return estimates.saveAndFlush(estimate);
		}
		catch (DataIntegrityViolationException ex) {
			// Another draft created at the same time.
			throw EstimateRuleException.conflict("Un chiffrage en cours existe déjà pour ce marché ou ce lot.");
		}
	}

	private Estimate draft(Long id) {
		Estimate estimate = estimates.lockById(id).orElseThrow(EstimateService::notFound);
		if (!estimate.isDraft()) {
			throw EstimateRuleException.conflict("Ce chiffrage est figé : créez-en une nouvelle version pour le modifier.");
		}
		return estimate;
	}

	private Long estimateOfItem(Long itemId) {
		return estimates.estimateOfItem(itemId)
			.orElseThrow(() -> EstimateRuleException.notFound("Poste introuvable."));
	}

	private Long estimateOfComponent(Long componentId) {
		return estimates.estimateOfComponent(componentId)
			.orElseThrow(() -> EstimateRuleException.notFound("Composante introuvable."));
	}

	private static EstimateItem item(Estimate estimate, Long itemId) {
		return estimate.getItems()
			.stream()
			.filter(item -> itemId.equals(item.getId()))
			.findFirst()
			.orElseThrow(() -> EstimateRuleException.notFound("Poste introuvable."));
	}

	private static EstimateComponent component(Estimate estimate, Long componentId) {
		return estimate.getItems()
			.stream()
			.flatMap(item -> item.getComponents().stream())
			.filter(component -> componentId.equals(component.getId()))
			.findFirst()
			.orElseThrow(() -> EstimateRuleException.notFound("Composante introuvable."));
	}

	private static EstimateRuleException notFound() {
		return EstimateRuleException.notFound("Chiffrage introuvable.");
	}

}
