package eu.gpefrance.tenders.tender;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import org.hibernate.annotations.BatchSize;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;

/**
 * A call for tenders in the common format. It groups the initial notice and
 * the notices published afterwards (rectifications, award, cancellation).
 */
@Entity
@Table(name = "tender")
public class Tender {

	/** The source of the tenders added by a user. */
	public static final String MANUAL_SOURCE = "MANUAL";

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, updatable = false)
	private String source;

	@Column(name = "external_id", nullable = false, updatable = false)
	private String externalId;

	/**
	 * Identifier of the procedure shared by every eForms notice of the
	 * consultation, whatever the source that publishes it (BOAMP
	 * contractfolderid, TED procedure-identifier), in lower case. Null when no
	 * notice gave one.
	 */
	@Column(name = "procedure_id")
	private String procedureId;

	/**
	 * The tender this one was merged into by a person, as a duplicate: it is
	 * then hidden from the lists, never deleted, and the merge can be undone.
	 */
	@Column(name = "merged_into_id")
	private Long mergedIntoId;

	@Column(nullable = false)
	private String title;

	private String description;

	private String buyer;

	private String reference;

	private String location;

	@JdbcTypeCode(SqlTypes.ARRAY)
	@Column(nullable = false)
	private List<String> departments = new ArrayList<>();

	@JdbcTypeCode(SqlTypes.ARRAY)
	@Column(name = "market_types", nullable = false)
	private List<String> marketTypes = new ArrayList<>();

	@Enumerated(EnumType.STRING)
	@Column(name = "procedure_type")
	private ProcedureType procedureType;

	@JdbcTypeCode(SqlTypes.ARRAY)
	@Column(name = "cpv_codes", nullable = false)
	private List<String> cpvCodes = new ArrayList<>();

	@Column(name = "estimated_amount")
	private BigDecimal estimatedAmount;

	@Column(name = "published_at")
	private LocalDate publishedAt;

	private Instant deadline;

	@Column(name = "forecast_publication")
	private LocalDate forecastPublication;

	@Column(name = "notice_url")
	private String noticeUrl;

	@Column(name = "platform_url")
	private String platformUrl;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false)
	private TenderStatus status;

	private Boolean retained;

	/** Domains of GPE (ELECTRICITY, PHOTOVOLTAIC, IRVE), see the filter's DomainRules. */
	@JdbcTypeCode(SqlTypes.ARRAY)
	@Column(nullable = false)
	private List<String> activities = new ArrayList<>();

	/** RULES, AI or MANUAL; null while never classified. A user wins over the AI, the AI over the rules. */
	@Column(name = "activities_source")
	private String activitiesSource;

	@Column(name = "filter_reason")
	private String filterReason;

	@Column(name = "filtered_at")
	private Instant filteredAt;

	@Enumerated(EnumType.STRING)
	@Column(name = "follow_up_status", nullable = false)
	private FollowUpStatus followUpStatus = FollowUpStatus.NEW;

	@Column(name = "follow_up_comment")
	private String followUpComment;

	@Column(name = "follow_up_by")
	private String followUpBy;

	@Column(name = "follow_up_at")
	private Instant followUpAt;

	@Column(name = "created_at", nullable = false, updatable = false)
	private Instant createdAt;

	@Column(name = "updated_at", nullable = false)
	private Instant updatedAt;

	// The list counts the lots of a whole page: loaded for many tenders at once.
	@OneToMany(mappedBy = "tender", cascade = CascadeType.ALL, orphanRemoval = true)
	@BatchSize(size = 100)
	@OrderBy("position")
	private List<Lot> lots = new ArrayList<>();

	// The list reads the outcome of a whole page from the notices.
	@OneToMany(mappedBy = "tender", cascade = CascadeType.ALL)
	@BatchSize(size = 100)
	@OrderBy("publishedAt, id")
	private List<TenderNotice> notices = new ArrayList<>();

	protected Tender() {
	}

	/**
	 * A tender added by a user, published in no source followed: it takes no
	 * part in the filter, the saved searches nor the retrieval of the files.
	 */
	public static Tender manual(TenderDetails details, String user, Instant now) {
		Tender tender = new Tender(MANUAL_SOURCE, "manual-" + UUID.randomUUID(), details, now);
		tender.followUp(FollowUpStatus.TO_STUDY, null, user, now);
		return tender;
	}

	public Tender(String source, String externalId, TenderDetails details, Instant now) {
		this.source = source;
		this.externalId = externalId;
		this.status = TenderStatus.ACTIVE;
		this.createdAt = now;
		this.title = details.title();
		update(details, now);
	}

	/**
	 * Applies the information of a more recent notice. Information the notice
	 * does not give is kept: a rectification never erases what was known.
	 */
	public void update(TenderDetails details, Instant now) {
		title = firstNonNull(details.title(), title);
		description = firstNonNull(details.description(), description);
		buyer = firstNonNull(details.buyer(), buyer);
		reference = firstNonNull(details.reference(), reference);
		location = firstNonNull(details.location(), location);
		if (!details.departments().isEmpty()) {
			departments = new ArrayList<>(details.departments());
		}
		if (!details.marketTypes().isEmpty()) {
			marketTypes = new ArrayList<>(details.marketTypes().stream().map(Enum::name).toList());
		}
		procedureType = firstNonNull(details.procedureType(), procedureType);
		if (!details.cpvCodes().isEmpty()) {
			cpvCodes = new ArrayList<>(details.cpvCodes());
		}
		estimatedAmount = firstNonNull(details.estimatedAmount(), estimatedAmount);
		publishedAt = firstNonNull(publishedAt, details.publishedAt());
		deadline = firstNonNull(details.deadline(), deadline);
		forecastPublication = firstNonNull(details.forecastPublication(), forecastPublication);
		noticeUrl = firstNonNull(noticeUrl, details.noticeUrl());
		platformUrl = firstNonNull(details.platformUrl(), platformUrl);
		if (!details.lots().isEmpty()) {
			lots.clear();
			for (int i = 0; i < details.lots().size(); i++) {
				lots.add(new Lot(this, i + 1, details.lots().get(i)));
			}
		}
		updatedAt = now;
	}

	/**
	 * Completes the tender with an earlier notice received after the ones
	 * applied, such as an initial notice collected after its complete
	 * rectification: only the information still unknown is taken, and the
	 * publication date becomes the earliest one.
	 */
	public void complete(TenderDetails details, Instant now) {
		description = firstNonNull(description, details.description());
		buyer = firstNonNull(buyer, details.buyer());
		reference = firstNonNull(reference, details.reference());
		location = firstNonNull(location, details.location());
		if (departments.isEmpty()) {
			departments = new ArrayList<>(details.departments());
		}
		if (marketTypes.isEmpty()) {
			marketTypes = new ArrayList<>(details.marketTypes().stream().map(Enum::name).toList());
		}
		procedureType = firstNonNull(procedureType, details.procedureType());
		if (cpvCodes.isEmpty()) {
			cpvCodes = new ArrayList<>(details.cpvCodes());
		}
		estimatedAmount = firstNonNull(estimatedAmount, details.estimatedAmount());
		if (details.publishedAt() != null && (publishedAt == null || details.publishedAt().isBefore(publishedAt))) {
			publishedAt = details.publishedAt();
		}
		deadline = firstNonNull(deadline, details.deadline());
		noticeUrl = firstNonNull(noticeUrl, details.noticeUrl());
		platformUrl = firstNonNull(platformUrl, details.platformUrl());
		if (lots.isEmpty()) {
			for (int i = 0; i < details.lots().size(); i++) {
				lots.add(new Lot(this, i + 1, details.lots().get(i)));
			}
		}
		updatedAt = now;
	}

	/**
	 * Records the procedure identifier given by a notice, if none is known
	 * yet. A different identifier is never written over the first one.
	 * @return false when the notice gives another identifier than the one known
	 */
	public boolean identifyProcedure(String procedureId) {
		if (procedureId == null || procedureId.equals(this.procedureId)) {
			return true;
		}
		if (this.procedureId != null) {
			return false;
		}
		this.procedureId = procedureId;
		return true;
	}

	/**
	 * Adds a notice of the source of the tender to its history.
	 */
	public TenderNotice addNotice(Long rawNoticeId, String externalId, NoticeKind kind, LocalDate publishedAt,
			Instant deadline, String details) {
		return addNotice(source, rawNoticeId, externalId, kind, publishedAt, deadline, details);
	}

	/**
	 * Adds a notice to the history of the tender. A notice of another source
	 * publishing the same consultation is only kept in the history: it never
	 * changes the tender.
	 */
	public TenderNotice addNotice(String noticeSource, Long rawNoticeId, String externalId, NoticeKind kind,
			LocalDate publishedAt, Instant deadline, String details) {
		TenderNotice notice = new TenderNotice(this, noticeSource, rawNoticeId, externalId, kind, publishedAt,
				deadline, details);
		notices.add(notice);
		return notice;
	}

	/**
	 * A new deadline announced by a rectification prevails; the former one
	 * stays visible in the notice history.
	 */
	public void changeDeadline(Instant newDeadline, Instant now) {
		deadline = newDeadline;
		updatedAt = now;
	}

	/**
	 * Records the outcome of the filtering criteria and its reason.
	 */
	public void applyFilter(boolean retained, String reason, Instant now) {
		this.retained = retained;
		this.filterReason = reason;
		this.filteredAt = now;
	}

	/** The domains found by the rules, unless the AI or a user already gave them. */
	public void classifyByRules(List<String> domains) {
		if (activitiesSource == null || "RULES".equals(activitiesSource)) {
			activities = new ArrayList<>(domains);
			activitiesSource = "RULES";
		}
	}

	/** The domains read by the AI in the consultation file: they replace those of the rules, not a user's. */
	public void classifyByAi(List<String> domains) {
		if (!"MANUAL".equals(activitiesSource)) {
			activities = new ArrayList<>(domains);
			activitiesSource = "AI";
		}
	}

	/** The domains chosen by a user: nothing replaces them afterwards. */
	public void classifyByHand(List<String> domains) {
		activities = new ArrayList<>(domains);
		activitiesSource = "MANUAL";
	}

	public List<String> getActivities() {
		return Collections.unmodifiableList(activities);
	}

	public String getActivitiesSource() {
		return activitiesSource;
	}

	public void followUp(FollowUpStatus status, String comment, String user, Instant now) {
		this.followUpStatus = status;
		this.followUpComment = comment;
		this.followUpBy = user;
		this.followUpAt = now;
	}

	/**
	 * A tender closed because its deadline passed is open again when a
	 * rectification of its source gives a deadline still to come. A tender
	 * awarded, cancelled or unsuccessful stays so.
	 */
	public void reopenIfDeadlineToCome(Instant now) {
		boolean awarded = notices.stream()
			.anyMatch(notice -> notice.getKind() == NoticeKind.AWARD && notice.getSource().equals(source));
		if (status == TenderStatus.CLOSED && !awarded && deadline != null && deadline.isAfter(now)) {
			changeStatus(TenderStatus.ACTIVE, now);
		}
	}

	/**
	 * Takes a notice of another tender, such as a duplicate being merged into
	 * this one: the same notice, with the same identifier, moves.
	 */
	public void takeNotice(TenderNotice notice) {
		notice.getTender().notices.remove(notice);
		notice.moveTo(this);
		notices.add(notice);
	}

	public void markMergedInto(Long tenderId) {
		this.mergedIntoId = tenderId;
	}

	public void unmerge() {
		this.mergedIntoId = null;
	}

	/**
	 * Gives back the state saved before a merge. The decision of the team and
	 * the follows are kept as they are now.
	 */
	public void restore(TenderState state) {
		title = state.title();
		description = state.description();
		buyer = state.buyer();
		reference = state.reference();
		location = state.location();
		departments = new ArrayList<>(state.departments());
		marketTypes = new ArrayList<>(state.marketTypes());
		procedureType = state.procedureType();
		cpvCodes = new ArrayList<>(state.cpvCodes());
		estimatedAmount = state.estimatedAmount();
		publishedAt = state.publishedAt();
		deadline = state.deadline();
		noticeUrl = state.noticeUrl();
		platformUrl = state.platformUrl();
		procedureId = state.procedureId();
		status = state.status();
		retained = state.retained();
		filterReason = state.filterReason();
		filteredAt = state.filteredAt();
		updatedAt = state.updatedAt();
		lots.clear();
		for (int i = 0; i < state.lots().size(); i++) {
			lots.add(new Lot(this, i + 1, state.lots().get(i)));
		}
	}

	public void cancel(Instant now) {
		changeStatus(TenderStatus.CANCELLED, now);
	}

	/**
	 * Closes an active tender, after its award or once its deadline has passed.
	 */
	public void close(Instant now) {
		if (status == TenderStatus.ACTIVE) {
			changeStatus(TenderStatus.CLOSED, now);
		}
	}

	private void changeStatus(TenderStatus newStatus, Instant now) {
		status = newStatus;
		updatedAt = now;
	}

	/** What its consultation file says, already chosen against what it knew. */
	public void completeFromDce(String buyer, Instant deadline, String location, List<String> departments, Instant now) {
		List<String> read = departments == null ? List.of() : departments;
		if (Objects.equals(buyer, this.buyer) && Objects.equals(deadline, this.deadline)
				&& Objects.equals(location, this.location) && read.equals(this.departments)) {
			return;
		}
		this.buyer = buyer;
		this.deadline = deadline;
		this.location = location;
		this.departments = new ArrayList<>(read);
		updatedAt = now;
		reopenIfDeadlineToCome(now);
	}

	private static <T> T firstNonNull(T first, T second) {
		return first != null ? first : second;
	}

	public Long getId() {
		return id;
	}

	public String getSource() {
		return source;
	}

	public String getExternalId() {
		return externalId;
	}

	public Long getMergedIntoId() {
		return mergedIntoId;
	}

	public String getProcedureId() {
		return procedureId;
	}

	public String getTitle() {
		return title;
	}

	public String getDescription() {
		return description;
	}

	public String getBuyer() {
		return buyer;
	}

	public String getReference() {
		return reference;
	}

	public String getLocation() {
		return location;
	}

	public List<String> getDepartments() {
		return Collections.unmodifiableList(departments);
	}

	public List<MarketType> getMarketTypes() {
		return marketTypes.stream().map(MarketType::valueOf).toList();
	}

	public ProcedureType getProcedureType() {
		return procedureType;
	}

	public List<String> getCpvCodes() {
		return Collections.unmodifiableList(cpvCodes);
	}

	public BigDecimal getEstimatedAmount() {
		return estimatedAmount;
	}

	public LocalDate getPublishedAt() {
		return publishedAt;
	}

	public Instant getDeadline() {
		return deadline;
	}

	public LocalDate getForecastPublication() {
		return forecastPublication;
	}

	public String getNoticeUrl() {
		return noticeUrl;
	}

	public String getPlatformUrl() {
		return platformUrl;
	}

	public TenderStatus getStatus() {
		return status;
	}

	/**
	 * @return {@code null} while the tender has not been filtered yet
	 */
	public Boolean getRetained() {
		return retained;
	}

	public String getFilterReason() {
		return filterReason;
	}

	public Instant getFilteredAt() {
		return filteredAt;
	}

	public FollowUpStatus getFollowUpStatus() {
		return followUpStatus;
	}

	public String getFollowUpComment() {
		return followUpComment;
	}

	public String getFollowUpBy() {
		return followUpBy;
	}

	public Instant getFollowUpAt() {
		return followUpAt;
	}

	public Instant getCreatedAt() {
		return createdAt;
	}

	public Instant getUpdatedAt() {
		return updatedAt;
	}

	public List<Lot> getLots() {
		return Collections.unmodifiableList(lots);
	}

	public List<TenderNotice> getNotices() {
		return Collections.unmodifiableList(notices);
	}

}
