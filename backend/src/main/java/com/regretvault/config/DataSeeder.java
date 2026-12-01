package com.regretvault.config;

import com.regretvault.entity.Item;
import com.regretvault.repository.ItemRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Seeds initial limited-stock flash-sale drops when the items table is empty.
 */
@Component
public class DataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final ItemRepository itemRepository;

    public DataSeeder(ItemRepository itemRepository) {
        this.itemRepository = itemRepository;
    }

    @Override
    public void run(String... args) {
        if (itemRepository.count() > 0) {
            log.info("Items table already populated ({} items); skipping seed.", itemRepository.count());
            return;
        }

        List<Item> drops = List.of(
                new Item("OP-1 Field Portable Synth", "AUDIO // HARDWARE", 199900, 2, "/drops/op1-field.svg"),
                new Item("Leica M6 TTL Matte Black", "OPTICS // ANALOG", 345000, 1, "/drops/leica-m6.svg"),
                new Item("Keychron Q1 HE Carbon", "INPUT // MECHANICAL", 22900, 4, "/drops/keychron-q1-he.svg"),
                new Item("Technics SL-1200MK7 Ltd", "AUDIO // VINYL", 119900, 3, "/drops/technics-1200.svg"),
                new Item("Weber Workshops EG-1 Grinder", "ESPRESSO // PRECISION", 385000, 1, "/drops/weber-eg1.svg"),
                new Item("Sony Walkman WM-D6C Pro", "AUDIO // CASSETTE", 84900, 3, "/drops/walkman-d6c.svg"),
                new Item("Braun Dieter Rams ET66 Calc", "DESIGN // ARCHIVE", 42500, 5, "/drops/braun-et66.svg"),
                new Item("Teenage Eng. TP-7 Field Recorder", "AUDIO // HARDWARE", 149900, 2, "/drops/tp7-recorder.svg")
        );

        itemRepository.saveAll(drops);
        log.info("Seeded {} limited-stock flash-sale drops into PostgreSQL.", drops.size());
    }
}
