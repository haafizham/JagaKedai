export interface paths {
    "/api/session": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** session */
        post: operations["session"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/runs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** createRun */
        post: operations["createRun"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/runs/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** getRun */
        get: operations["getRun"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/runs/{id}/advance": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** advance */
        post: operations["advance"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/runs/{id}/answer": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** answer */
        post: operations["answer"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/runs/{id}/cancel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** cancel */
        post: operations["cancel"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/checkpoints/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** getCheckpoint */
        get: operations["getCheckpoint"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/plans/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** getPlan */
        get: operations["getPlan"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/checkpoints/{id}/preview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** preview */
        post: operations["preview"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/checkpoints/{id}/decide": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** decide */
        post: operations["decide"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/purchase-orders/{id}/reply": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** reply */
        post: operations["reply"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/purchase-orders/{id}/receive": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** receive */
        post: operations["receive"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/purchase-orders/{id}/pdf": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** pdf */
        get: operations["pdf"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/notifications/{id}/retry": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** retry */
        post: operations["retry"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/price-documents/sample": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** sample */
        post: operations["sample"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/price-documents/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** document */
        get: operations["document"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/price-documents/{id}/confirm": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** confirm */
        post: operations["confirm"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/settings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** settings */
        patch: operations["settings"];
        trace?: never;
    };
    "/api/demo/reset": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** reset */
        post: operations["reset"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** health */
        get: operations["health"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/menus": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** menus */
        get: operations["menus"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/inventory": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** inventory */
        get: operations["inventory"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/audit": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** audit */
        get: operations["audit"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/purchase-orders": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** orders */
        get: operations["orders"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/dashboard": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** dashboard */
        get: operations["dashboard"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/plans/{id}/analysis": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** analysis */
        get: operations["analysis"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        Run: {
            runId: string;
            /** @enum {string} */
            status: "QUEUED" | "RUNNING" | "AWAITING_INPUT" | "AWAITING_APPROVAL" | "EXECUTING" | "AWAITING_SUPPLIER" | "COMPLETED" | "CANCELLED" | "CLOSED_NO_ACTION" | "PARTIAL_FAILED" | "FAILED";
            /** @enum {string} */
            mode: "MANUAL" | "AI";
            runRev: number;
            stateRev: number;
            checkpointId?: string;
            questionId?: string;
            question?: string;
            events: components["schemas"]["Event"][];
            lastSeq: number;
            proposalIds: string[];
            options?: {
                ref: string;
                label: string;
                sourceRefs: string[];
            }[];
            recovery?: components["schemas"]["RecoveryReport"];
        };
        Checkpoint: {
            checkpointId: string;
            /** @enum {string} */
            status: "PENDING" | "APPROVED" | "REJECTED" | "STALE" | "CANCELLED";
            digest: string;
            plan: components["schemas"]["Proposal"];
            /** Format: date-time */
            expiresAt: string;
            requiredAcks: string[];
            retained: string[];
            replaced: string[];
            locked: string[];
            /** @enum {string} */
            delivery: "SIMULATED" | "TELEGRAM_DEMO" | "NONE";
            policy?: components["schemas"]["RecoveryPolicy"];
        };
        Proposal: {
            id: string;
            /** @enum {string} */
            kind: "PURCHASE" | "MENU";
            basisRev: number;
            engine: string;
            lines: {
                /** @enum {string} */
                supplier: "SUP-UNGGAS" | "SUP-TANI" | "SUP-KEMAS" | "SUP-SERBA";
                /** @enum {string} */
                ingredient: "AYM" | "CBR" | "BWG" | "BRS" | "MNY" | "TPG" | "TLR" | "KLT" | "KJU" | "KPS" | "TGL" | "KMS";
                packs: number;
                packSize: number;
                packPriceIdr: number;
                costIdr: number;
                allocatedShippingIdr: number;
            }[];
            portions: {
                GBJ?: number;
                GKL?: number;
                NKC?: number;
                PGO?: number;
                GSI?: number;
                EKS?: number;
                ETJ?: number;
                TLD?: number;
            };
            totalIdr: number;
            shippingIdr: number;
            limitIdr: number;
            sourceRefs: string[];
            warnings: string[];
            changes: {
                /** @enum {string} */
                menu: "GBJ" | "GKL" | "NKC" | "PGO" | "GSI" | "EKS" | "ETJ" | "TLD";
                /** @enum {string} */
                platform: "GOFOOD" | "GRABFOOD" | "SHOPEEFOOD";
                /** @enum {string} */
                action: "REPRICE" | "DISABLE_PROMO";
                beforeIdr: number;
                afterIdr: number;
            }[];
            summary: components["schemas"]["Metric"][];
            recoveryChoice?: components["schemas"]["RecoveryOption"];
        };
        Receipt: {
            resourceId: string;
            stateRev: number;
            status: string;
        };
        Error: {
            code: string;
            message: string;
            requestId: string;
            retryable: boolean;
        };
        Event: {
            seq: number;
            /** @enum {string} */
            kind: "STATE" | "TOOL" | "QUESTION" | "REVIEW" | "DELIVERY" | "ERROR";
            label: string;
            runId: string;
            /** @enum {string} */
            actor?: "MODEL" | "SYSTEM" | "MANUAL" | "OWNER";
            basisRev?: number;
            /** @enum {string} */
            tool?: "read_business_state" | "audit_margins" | "plan_procurement" | "plan_portions" | "compare_plans" | "project_cycle" | "propose_menu_fixes" | "interpret_reply" | "ask_owner" | "submit_for_approval" | "finish" | "find_feasible_adjustments" | "compare_business_strategies" | "analyze_break_even";
            stepRef?: string;
            observationRef?: string;
            reasonCode?: string;
            elapsedMs?: number;
        } & unknown;
        sessionInput: Record<string, never>;
        createRunInput: {
            stateRev: number;
            /** @enum {string} */
            mode: "MANUAL" | "AI";
            /** @enum {string} */
            goal: "PURCHASE" | "MARGIN" | "REVIEW";
            text?: string;
            targets?: {
                GBJ?: number;
                GKL?: number;
                NKC?: number;
                PGO?: number;
                GSI?: number;
                EKS?: number;
                ETJ?: number;
                TLD?: number;
            };
            budgetLimitIdr?: number;
            exclude?: ("SUP-UNGGAS" | "SUP-TANI" | "SUP-KEMAS" | "SUP-SERBA")[];
            aiConsent?: boolean;
            policy?: components["schemas"]["RecoveryPolicy"];
        } & unknown;
        advanceInput: {
            runRev: number;
            afterSeq: number;
        };
        answerInput: {
            runRev: number;
            questionId: string;
            text: string;
        } | {
            runRev: number;
            questionId: string;
            targets: {
                GBJ?: number;
                GKL?: number;
                NKC?: number;
                PGO?: number;
                GSI?: number;
                EKS?: number;
                ETJ?: number;
                TLD?: number;
            };
            budgetLimitIdr?: number;
            exclude?: ("SUP-UNGGAS" | "SUP-TANI" | "SUP-KEMAS" | "SUP-SERBA")[];
        } | {
            runRev: number;
            questionId: string;
            selectedRef: string;
        } | {
            runRev: number;
            questionId: string;
            targets?: {
                GBJ?: number;
                GKL?: number;
                NKC?: number;
                PGO?: number;
                GSI?: number;
                EKS?: number;
                ETJ?: number;
                TLD?: number;
            };
            budgetLimitIdr: number;
            exclude?: ("SUP-UNGGAS" | "SUP-TANI" | "SUP-KEMAS" | "SUP-SERBA")[];
        } | {
            runRev: number;
            questionId: string;
            targets?: {
                GBJ?: number;
                GKL?: number;
                NKC?: number;
                PGO?: number;
                GSI?: number;
                EKS?: number;
                ETJ?: number;
                TLD?: number;
            };
            budgetLimitIdr?: number;
            exclude: ("SUP-UNGGAS" | "SUP-TANI" | "SUP-KEMAS" | "SUP-SERBA")[];
        } | {
            runRev: number;
            questionId: string;
            recoverySelection: {
                optionRef: string;
                basisRev: number;
                acceptLimitForReviewIdr: number;
            };
        } | {
            runRev: number;
            questionId: string;
            narrowScope: {
                basisRev: number;
                /** @enum {string} */
                menu: "GBJ" | "GKL" | "NKC" | "PGO" | "GSI" | "EKS" | "ETJ" | "TLD";
                newFloor: number;
            };
        };
        cancelInput: {
            runRev: number;
        };
        previewInput: {
            stateRev: number;
            digest: string;
            edit: {
                lines: {
                    /** @enum {string} */
                    ingredient: "AYM" | "CBR" | "BWG" | "BRS" | "MNY" | "TPG" | "TLR" | "KLT" | "KJU" | "KPS" | "TGL" | "KMS";
                    /** @enum {string} */
                    supplier: "SUP-UNGGAS" | "SUP-TANI" | "SUP-KEMAS" | "SUP-SERBA";
                    packs: number;
                }[];
                portions: {
                    GBJ?: number;
                    GKL?: number;
                    NKC?: number;
                    PGO?: number;
                    GSI?: number;
                    EKS?: number;
                    ETJ?: number;
                    TLD?: number;
                };
            } | {
                optionRefs: string[];
            };
        };
        decideInput: {
            stateRev: number;
            digest: string;
            /** @enum {string} */
            decision: "APPROVE";
            acknowledgements: string[];
        } | {
            stateRev: number;
            digest: string;
            /** @enum {string} */
            decision: "REJECT";
            /** @enum {string} */
            reason: "COST" | "SUPPLIER" | "QUANTITY" | "OTHER";
            detail?: string;
        };
        replyInput: {
            stateRev: number;
            poRev: number;
            reply: {
                /** @enum {string} */
                kind: "CONFIRM" | "REJECT";
            } | {
                /** @enum {string} */
                kind: "PARTIAL";
                /** @enum {string} */
                ingredient: "AYM" | "CBR" | "BWG" | "BRS" | "MNY" | "TPG" | "TLR" | "KLT" | "KJU" | "KPS" | "TGL" | "KMS";
                packs: number;
            } | {
                /** @enum {string} */
                kind: "DELAY";
                newLeadHours: number;
            } | {
                /** @enum {string} */
                kind: "PRICE";
                /** @enum {string} */
                ingredient: "AYM" | "CBR" | "BWG" | "BRS" | "MNY" | "TPG" | "TLR" | "KLT" | "KJU" | "KPS" | "TGL" | "KMS";
                packSize: number;
                packPriceIdr: number;
            } | {
                /** @enum {string} */
                kind: "TEXT";
                text: string;
            };
        };
        receiveInput: {
            stateRev: number;
            poRev: number;
            /** @constant */
            fullReceipt: true;
        };
        retryInput: {
            jobRev: number;
            acceptDuplicateRisk: boolean;
        };
        sampleInput: {
            /** @enum {string} */
            mode: "MANUAL" | "AI";
            aiConsent?: boolean;
        };
        confirmInput: {
            stateRev: number;
            documentRev: number;
            digest: string;
        };
        settingsInput: {
            stateRev: number;
            minimumReserveIdr: number;
            minMarginBps: number;
            maxPriceIncreaseBps: number;
        };
        resetInput: {
            stateRev: number;
            /** @constant */
            confirm: true;
        };
        Metric: {
            code: string;
            unit: string;
            value: number | null;
            /** @enum {string} */
            sku?: "AYM" | "CBR" | "BWG" | "BRS" | "MNY" | "TPG" | "TLR" | "KLT" | "KJU" | "KPS" | "TGL" | "KMS";
            /** @enum {string} */
            supplier?: "SUP-UNGGAS" | "SUP-TANI" | "SUP-KEMAS" | "SUP-SERBA";
            /** @enum {string} */
            menu?: "GBJ" | "GKL" | "NKC" | "PGO" | "GSI" | "EKS" | "ETJ" | "TLD";
            /** @enum {string} */
            platform?: "GOFOOD" | "GRABFOOD" | "SHOPEEFOOD";
        };
        DocumentPage: {
            stateRev: number;
            items: {
                documentRev: number;
                digest: string;
                /** @enum {string} */
                mode: "MANUAL" | "AI";
                /** @enum {string} */
                supplier: "SUP-UNGGAS" | "SUP-TANI" | "SUP-KEMAS" | "SUP-SERBA";
                /** @enum {string} */
                ingredient: "AYM" | "CBR" | "BWG" | "BRS" | "MNY" | "TPG" | "TLR" | "KLT" | "KJU" | "KPS" | "TGL" | "KMS";
                packSize: number;
                oldPackPriceIdr: number;
                newPackPriceIdr: number;
                /** @enum {string} */
                validation: "MATCH" | "MISMATCH" | "UNREADABLE";
            }[];
            nextCursor?: string;
        };
        MenusPage: {
            stateRev: number;
            items: {
                /** @enum {string} */
                menu: "GBJ" | "GKL" | "NKC" | "PGO" | "GSI" | "EKS" | "ETJ" | "TLD";
                /** @enum {string} */
                platform: "GOFOOD" | "GRABFOOD" | "SHOPEEFOOD";
                priceIdr: number;
                promoIdr: number;
                commissionIdr: number;
                feeTaxIdr: number;
                fixedFeeIdr: number;
                netIdr: number;
                hppIdr: number | null;
                marginIdr: number | null;
                marginBps: number | null;
                /** @enum {string} */
                basis: "CATALOG" | "PLAN" | "MIXED";
                basisRev: number;
                /** @enum {string} */
                status: "MERAH" | "KUNING" | "HIJAU" | "NET_NON_POSITIVE" | "NO_BASIS";
                optionRefs: string[];
            }[];
            nextCursor?: string;
        };
        InventoryPage: {
            stateRev: number;
            items: {
                /** @enum {string} */
                ingredient: "AYM" | "CBR" | "BWG" | "BRS" | "MNY" | "TPG" | "TLR" | "KLT" | "KJU" | "KPS" | "TGL" | "KMS";
                /** @enum {string} */
                unit: "g" | "ml" | "pcs";
                stock: number;
                inbound: number;
                safetyStock: number;
                need: number;
                shortage: number;
                offers: {
                    /** @enum {string} */
                    supplier: "SUP-UNGGAS" | "SUP-TANI" | "SUP-KEMAS" | "SUP-SERBA";
                    packSize: number;
                    packPriceIdr: number;
                    stockPacks: number;
                    moqPacks: number;
                    leadTimeHours: number;
                    sourceRef: string;
                }[];
                recipes: {
                    /** @enum {string} */
                    menu: "GBJ" | "GKL" | "NKC" | "PGO" | "GSI" | "EKS" | "ETJ" | "TLD";
                    qty: number;
                }[];
            }[];
            nextCursor?: string;
        };
        AuditPage: {
            stateRev: number;
            items: {
                /** Format: date-time */
                at: string;
                /** @enum {string} */
                actor: "OWNER" | "SYSTEM" | "AGENT" | "SUPPLIER_SIM";
                kind: string;
                resourceRef: string;
                before: string;
                after: string;
                cashDeltaIdr: number;
            }[];
            nextCursor?: string;
        };
        OrdersPage: {
            stateRev: number;
            items: {
                id: string;
                poRev: number;
                /** @enum {string} */
                supplier: "SUP-UNGGAS" | "SUP-TANI" | "SUP-KEMAS" | "SUP-SERBA";
                lines: {
                    /** @enum {string} */
                    supplier: "SUP-UNGGAS" | "SUP-TANI" | "SUP-KEMAS" | "SUP-SERBA";
                    /** @enum {string} */
                    ingredient: "AYM" | "CBR" | "BWG" | "BRS" | "MNY" | "TPG" | "TLR" | "KLT" | "KJU" | "KPS" | "TGL" | "KMS";
                    packs: number;
                    packSize: number;
                    packPriceIdr: number;
                    costIdr: number;
                    allocatedShippingIdr: number;
                }[];
                shippingIdr: number;
                totalIdr: number;
                etaHours: number;
                /** @enum {string} */
                status: "APPROVED" | "SENT" | "CONFIRMED" | "RECEIVED" | "REJECTED" | "CANCELLED";
                notifications: {
                    jobId: string;
                    jobRev: number;
                    /** @enum {string} */
                    status: "PENDING" | "SENDING" | "SENT" | "FAILED" | "UNKNOWN" | "SIMULATED" | "VOID";
                    /** @enum {string} */
                    kind: "ORDER" | "CANCEL";
                }[];
                actions: string[];
            }[];
            nextCursor?: string;
        };
        DashboardPage: {
            stateRev: number;
            items: {
                kind: string;
                priority: number;
                status: string;
                /** @enum {string} */
                mode: "MANUAL" | "AI";
                reason: string;
                freeIdr: number;
                runId?: string;
                checkpointId?: string;
                poId?: string;
            }[];
            nextCursor?: string;
        };
        AnalysisPage: {
            stateRev: number;
            items: {
                /** @enum {string} */
                kind: "COVERAGE" | "COST" | "MARGIN" | "CYCLE" | "COMPARISON" | "OPTION" | "EVIDENCE" | "RISK";
                basisRev: number;
                label: string;
                metrics: components["schemas"]["Metric"][];
                sourceRefs: string[];
                assumptions: string[];
                warnings: string[];
                optionRef?: string;
                allowed?: boolean;
                quote?: string;
            }[];
            nextCursor?: string;
        };
        RecoveryPolicy: {
            commitments: {
                ref: string;
                /** @enum {string} */
                menu: "GBJ" | "GKL" | "NKC" | "PGO" | "GSI" | "EKS" | "ETJ" | "TLD";
                committedPortions: number;
                /** @enum {string} */
                commitmentStatus: "CONFIRMED" | "PREPAID" | "DEPOSIT";
                fulfillmentDeadlineHours: number;
                netPerPortionIdr: number;
            }[];
            prepHours: number;
            flexibility: {
                /** @enum {string} */
                menu: "GBJ" | "GKL" | "NKC" | "PGO" | "GSI" | "EKS" | "ETJ" | "TLD";
                minimumRequiredPortions: number;
            }[];
            /** @enum {string} */
            priority: "KEEP_PORTIONS" | "LOWEST_SPEND" | "CYCLE_RESULT";
            allowBudgetPreview: boolean;
        };
        RecoveryOption: {
            optionRef: string;
            basisRev: number;
            portions: {
                GBJ?: number;
                GKL?: number;
                NKC?: number;
                PGO?: number;
                GSI?: number;
                EKS?: number;
                ETJ?: number;
                TLD?: number;
            };
            total: number;
            amount: number;
            add: number;
            freeAfter: number;
            committed: number;
            fullIdr: number;
            lowIdr: number;
            breakEven: number | null;
            proposedLimitIdr: number;
            /** @enum {string} */
            priority: "KEEP_PORTIONS" | "LOWEST_SPEND" | "CYCLE_RESULT";
            /** @enum {string} */
            status: "WITHIN_LIMIT" | "PREVIEW_ONLY";
            sourceRefs: string[];
        } & (unknown & unknown);
        RecoveryReport: {
            /** @enum {string} */
            status: "READY" | "PREVIEW_ONLY" | "SEARCH_LIMIT" | "NO_FEASIBLE_OPTION" | "DEADLINE" | "INSUFFICIENT_CASH" | "NO_BASIS" | "LOCKED_CONTEXT_REQUIRED";
            basisRev: number;
            policy: components["schemas"]["RecoveryPolicy"];
            budgetLimitIdr: number;
            options: components["schemas"]["RecoveryOption"][];
            evaluated: number;
            exhaustive: boolean;
            signals?: components["schemas"]["DecisionSignals"];
        } & (unknown & unknown & unknown & unknown & unknown & unknown & unknown);
        IncrementTest: {
            baseRef: string;
            higherRef: string;
            /** @enum {string} */
            menu: "GBJ" | "GKL" | "NKC" | "PGO" | "GSI" | "EKS" | "ETJ" | "TLD";
            gap: number;
            netIdr: number;
            fullDeltaIdr: number;
            minimumToBeat: number | null;
            extraSold: number;
            deltaIdr: number;
        };
        CashStep: {
            baseRef: string;
            lowerTotal: number;
            releasedIdr: number;
            fullLostIdr: number;
        };
        DecisionSignals: {
            basisRev: number;
            sourceRefs: string[];
            increment: components["schemas"]["IncrementTest"] | null;
            cashStep: components["schemas"]["CashStep"] | null;
            /** @enum {string} */
            reason: "COMPARABLE" | "NO_BASIS" | "NO_PAIR" | "OUTSIDE_SCOPE";
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    session: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["sessionInput"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        stateRev: number;
                        aiAvailable: boolean;
                    };
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    createRun: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["createRunInput"];
            };
        };
        responses: {
            /** @description OK */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Run"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    getRun: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Run"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    advance: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["advanceInput"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "text/event-stream": string;
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    answer: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["answerInput"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Run"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    cancel: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["cancelInput"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Run"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    getCheckpoint: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Checkpoint"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    getPlan: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Proposal"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    preview: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["previewInput"];
            };
        };
        responses: {
            /** @description OK */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Checkpoint"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    decide: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["decideInput"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Receipt"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    reply: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["replyInput"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Receipt"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    receive: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["receiveInput"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Receipt"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    pdf: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/pdf": string;
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    retry: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["retryInput"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Receipt"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    sample: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["sampleInput"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Receipt"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    document: {
        parameters: {
            query?: {
                cursor?: string;
            };
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DocumentPage"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    confirm: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["confirmInput"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Receipt"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    settings: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["settingsInput"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Receipt"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    reset: {
        parameters: {
            query?: never;
            header: {
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["resetInput"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Receipt"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    health: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        ready: boolean;
                    };
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    menus: {
        parameters: {
            query?: {
                cursor?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MenusPage"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    inventory: {
        parameters: {
            query?: {
                cursor?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InventoryPage"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    audit: {
        parameters: {
            query?: {
                cursor?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AuditPage"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    orders: {
        parameters: {
            query?: {
                cursor?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrdersPage"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    dashboard: {
        parameters: {
            query?: {
                cursor?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DashboardPage"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
    analysis: {
        parameters: {
            query?: {
                cursor?: string;
            };
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AnalysisPage"];
                };
            };
            /** @description Error before streaming */
            default: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Error"];
                };
            };
        };
    };
}
